import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import Fastify from 'fastify'
import cookies from '@fastify/cookie'
import rateLimit from '@fastify/rate-limit'
import serve from '@fastify/static'
import { z } from 'zod'
import { eventSchema, type SpaceEvent } from '../src/events.ts'
import { installAuth, matches } from './auth.ts'
import type { Config } from './config.ts'
import { openStore } from './store.ts'
import { installChat, bridgePath, unreadReplies } from './chat.ts'
import { installPush } from './push.ts'

export async function buildApp(cfg: Config, file: string) {
  const app = Fastify({ bodyLimit: 512 * 1024, requestTimeout: 15000 })
  const store = openStore(file)
  const version = readFileSync('VERSION', 'utf8').trim()
  await app.register(cookies)
  app.addHook('onRoute', (route) => {
    if (route.url.startsWith('/auth/') && route.method === 'POST')
      route.config = { ...route.config, rateLimit: { max: 20, timeWindow: 60000 } }
  })
  await app.register(rateLimit, { global: false, max: 30, timeWindow: 60_000 })
  app.setErrorHandler((err, req, res) => {
    const code = err instanceof Error ? err.name : 'RequestError'
    console.error(`Request failed on ${req.routeOptions.url}: ${code}`)
    const status =
      err instanceof Error && 'statusCode' in err && typeof err.statusCode === 'number'
        ? err.statusCode
        : 500
    res.code(status).send({ error: 'request_failed' })
  })
  app.addHook('onRequest', async (req, res) => {
    res
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'no-referrer')
      .header(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      )
    if (req.method === 'POST') {
      if (req.routeOptions.url === '/api/v1/events') {
        if (!matches(req.headers.authorization ?? '', `Bearer ${cfg.COLLECTOR_TOKEN}`))
          return res.code(401).send()
      } else if (req.routeOptions.url === bridgePath) {
        if (
          !cfg.CHAT_BRIDGE_TOKEN ||
          !matches(req.headers.authorization ?? '', `Bearer ${cfg.CHAT_BRIDGE_TOKEN}`)
        )
          return res.code(401).send()
      } else if (
        req.headers.origin !== cfg.PUBLIC_ORIGIN ||
        !req.headers['content-type']?.startsWith('application/json')
      ) {
        return res.code(403).send()
      }
    }
  })
  const authenticated = installAuth(app, store.db, cfg, (req, res) => push.forget(req, res))
  const subscribers = new Set<(events: SpaceEvent[] | number | null) => void>()
  const push = installPush(app, store, cfg, authenticated)
  installChat(app, store.db, cfg, authenticated, (newReply) => {
    const unread = unreadReplies(store.db, cfg)
    for (const notify of subscribers) notify(unread)
    if (newReply) push.reply()
  })
  app.addHook('preClose', async () => {
    for (const notify of subscribers) notify(null)
  })
  app.addHook('onClose', async () => {
    store.db.close()
  })
  app.get('/healthz', async (_, reply) => {
    store.db.prepare('SELECT id FROM owner LIMIT 1').get()
    return reply.code(204).send()
  })
  const batch = z.array(eventSchema).max(100)
  app.post('/api/v1/events', async (req, res) => {
    const input = batch.safeParse(req.body)
    if (
      !input.success ||
      input.data.some(
        (e) =>
          e.mode !== 'live' ||
          e.sourceId !== cfg.SOURCE_ID ||
          Date.parse(e.observedAt) > Date.now() + 30000,
      )
    )
      return res.code(400).send({ error: 'invalid_events' })
    if (input.data.length && cfg.OFFICE_MODE !== 'live') return res.code(409).send()
    const accepted = store.append(input.data)
    if (accepted.length) {
      for (const notify of subscribers) notify(accepted)
      push.observe(accepted)
    }
    return res.code(204).send()
  })
  app.get('/api/version', async (req, res) => {
    if (!authenticated(req)) return res.code(401).send()
    return { version, channel: cfg.AI_AGENT_SPACE_TAG.includes('beta') ? 'beta' : 'stable' }
  })
  app.get('/api/v1/live', async (req, res) => {
    if (!authenticated(req)) return res.code(401).send()
    if (cfg.OFFICE_MODE !== 'live') return res.code(409).send()
    const initial = store.read(cfg.SOURCE_ID)
    res.hijack()
    const output = res.raw
    output.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    })
    // A single snapshot can fill Node's write buffer even on a fast connection.
    // Keep subsequent frames in order until drain, bounded per subscriber.
    let pending = ''
    let pendingBytes = 0
    let blockedAt = 0
    function write(frame: string) {
      if (output.writableEnded || output.destroyed) return
      if (!output.writableNeedDrain) {
        if (!output.write(frame)) blockedAt = Date.now()
        return
      }
      pendingBytes += Buffer.byteLength(frame)
      if (pendingBytes > 1024 * 1024 || Date.now() - blockedAt >= 30_000) {
        output.destroy()
        return
      }
      pending += frame
    }
    output.on('drain', () => {
      if (!pending) return
      if (!authenticated(req)) return output.end()
      const frames = pending
      pending = ''
      pendingBytes = 0
      write(frames)
    })
    function notify(events: SpaceEvent[] | number | null) {
      if (events === null || !authenticated(req)) {
        output.end()
        return
      }
      if (typeof events === 'number') {
        write(`event: unread\ndata: ${events}\n\n`)
        return
      }
      write(events.length ? `event: update\ndata: ${JSON.stringify(events)}\n\n` : ': heartbeat\n\n')
    }
    write(`event: snapshot\ndata: ${JSON.stringify(initial)}\n\n`)
    if (cfg.CHAT_BRIDGE_TOKEN) notify(unreadReplies(store.db, cfg))
    subscribers.add(notify)
    const timer = setInterval(() => notify([]), 15000)
    output.on('close', () => {
      clearInterval(timer)
      subscribers.delete(notify)
    })
  })
  await app.register(serve, {
    root: resolve('dist'),
    index: 'index.html',
    cacheControl: false,
    setHeaders(res, file) {
      if (/[\\/]assets[\\/]sw-[\w-]+\.js$/.test(file)) res.header('Service-Worker-Allowed', '/')
    },
  })
  return app
}
