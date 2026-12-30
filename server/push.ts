import { createHash, createHmac, randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { generateVAPIDKeys, sendNotification, WebPushError } from 'web-push'
import { z } from 'zod'
import { ingest, view, type Space, type SpaceEvent } from '../src/events.ts'
import { decrypt, encrypt } from './auth.ts'
import { unreadReplies } from './chat.ts'
import type { Config } from './config.ts'
import type { openStore } from './store.ts'

// A subscription is browser-supplied. Never let it choose an arbitrary server.
const endpoint = z
  .url({ protocol: /^https$/ })
  .max(4096)
  .refine((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    return (
      !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
        url.hostname,
      )
    )
  })
const subscription = z.strictObject({
  endpoint,
  keys: z.strictObject({
    p256dh: z.base64url().length(87),
    auth: z.base64url().length(22),
  }),
})
const keys = z.object({ publicKey: z.string(), privateKey: z.string() })
const device = 'space_push'
const route = '/api/v1/push'

export function installPush(
  app: FastifyInstance,
  store: ReturnType<typeof openStore>,
  cfg: Config,
  owner: (req: FastifyRequest) => boolean,
) {
  const { db } = store
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_key(id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS push_devices(
      id TEXT PRIMARY KEY, endpoint_hash TEXT NOT NULL UNIQUE, value TEXT NOT NULL, expires INTEGER NOT NULL
    );
    DELETE FROM push_devices WHERE NOT EXISTS (SELECT 1 FROM owner WHERE id=1);
  `)
  const key = createHmac('sha256', Buffer.from(cfg.APP_KEY, 'hex')).update('space:push:v1').digest()
  function vapid() {
    const row = db.prepare('SELECT value FROM push_key WHERE id=1').get()
    if (row) return keys.parse(JSON.parse(decrypt(String(row.value), key)))
    const pair = generateVAPIDKeys()
    db.prepare('INSERT INTO push_key VALUES (1,?)').run(encrypt(JSON.stringify(pair), key))
    return pair
  }
  const remove = db.prepare('DELETE FROM push_devices WHERE id=?')
  const cookie = {
    path: '/',
    secure: cfg.PUBLIC_ORIGIN.startsWith('https:'),
    httpOnly: true,
    sameSite: 'lax' as const,
  }
  function forget(req: FastifyRequest, res: FastifyReply) {
    if (req.cookies[device]) remove.run(req.cookies[device])
    res.clearCookie(device, cookie)
  }
  let space: Space = { agents: new Map() }
  let known = new Set<string>()
  const devices = db.prepare('SELECT id,value FROM push_devices WHERE expires > ?')
  const enabled = () =>
    !!db.prepare('SELECT 1 FROM push_devices WHERE expires > ? LIMIT 1').get(Date.now())
  const identity = (space: Space) => {
    const ids = new Set<string>()
    for (const { agent } of space.agents.values())
      if (agent.state.kind === 'waiting') ids.add(`agent:${agent.id}:${agent.state.since}`)
    for (const task of space.tasks?.values() ?? [])
      if (task.input) ids.add(`task:${task.id}:${task.input.since}`)
    return ids
  }
  function initialise() {
    space = store.read(cfg.SOURCE_ID).reduce<Space>(ingest, { agents: new Map() })
    known = new Set(view(space, Date.now()).needs.map((n) => `${n.key}:${n.since}`))
  }
  if (cfg.OFFICE_MODE === 'live' && enabled()) initialise()
  if (cfg.OFFICE_MODE === 'live') {
    app.get(route, async (req, res) => {
      if (!owner(req)) return res.code(401).send()
      const subscribed = !!db
        .prepare('SELECT 1 FROM push_devices WHERE id=? AND expires>?')
        .get(req.cookies[device] ?? '', Date.now())
      return { publicKey: vapid().publicKey, subscribed }
    })
    app.post(route, { config: { rateLimit: { max: 12, timeWindow: 60000 } } }, async (req, res) => {
      if (!owner(req)) return res.code(401).send()
      if (z.strictObject({ disable: z.literal(true) }).safeParse(req.body).success) {
        forget(req, res)
        return { ok: true }
      }
      const input = subscription.safeParse(req.body)
      if (!input.success) return res.code(400).send()
      if (!enabled()) initialise()
      const id = randomUUID()
      const hash = createHash('sha256').update(input.data.endpoint).digest('hex')
      const value = encrypt(JSON.stringify(input.data), key)
      if (req.cookies[device]) remove.run(req.cookies[device])
      db.prepare('DELETE FROM push_devices WHERE expires<=?').run(Date.now())
      db.prepare('INSERT OR REPLACE INTO push_devices VALUES (?,?,?,?)').run(
        id,
        hash,
        value,
        Date.now() + 365 * 86400_000,
      )
      res.setCookie(device, id, { ...cookie, maxAge: 365 * 86400 })
      return { ok: true }
    })
  }

  async function deliver(id: string, value: string, payload: string) {
    try {
      const sub = subscription.parse(JSON.parse(decrypt(value, key)))
      await sendNotification(sub, payload, {
        vapidDetails: { subject: cfg.PUBLIC_ORIGIN, ...vapid() },
        TTL: 60,
        timeout: 10000,
        urgency: 'high',
      })
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : undefined
      if ((status === 404 || status === 410) && db.isOpen) remove.run(id)
      else console.warn('Web Push delivery failed', status ?? 'unavailable')
    }
  }
  function notify(kind: 'request' | 'chat', waiting: number) {
    const payload = JSON.stringify({ kind, count: waiting + unreadReplies(db, cfg) })
    for (const row of devices.all(Date.now())) void deliver(String(row.id), String(row.value), payload)
  }
  return {
    forget,
    reply() {
      if (enabled()) notify('chat', view(space, Date.now()).needs.length)
    },
    observe(events: SpaceEvent[]) {
      if (!enabled()) return
      space = events.reduce<Space>(ingest, space)
      const { needs } = view(space, Date.now())
      const current = new Set(needs.map((n) => `${n.key}:${n.since}`))
      if ([...current].some((id) => !known.has(id))) notify('request', current.size)
      // Losing a heartbeat hides a wait but does not make it a new request on reconnect.
      const stillOpen = identity(space)
      for (const id of known) if (stillOpen.has(id)) current.add(id)
      known = current
    },
  }
}
