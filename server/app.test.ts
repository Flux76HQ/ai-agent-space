import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TOTP } from 'otpauth'
import { sendNotification, generateVAPIDKeys } from 'web-push'
import { parse } from 'yaml'
import { afterEach, expect, it, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { buildApp } from './app.ts'
import { config, validatePath } from './config.ts'
import { openStore } from './store.ts'
import type { SpaceEvent } from '../src/events.ts'

vi.mock('web-push', async (actual) => ({
  ...(await actual<typeof import('web-push')>()),
  sendNotification: vi.fn(),
}))

const secret = () => randomBytes(32).toString('hex')
const cfg = config({
  DATA_PATH: '/mnt/user/appdata/space',
  PUBLIC_ORIGIN: 'https://example.org',
  APP_KEY: secret(),
  SETUP_KEY: secret(),
  COLLECTOR_TOKEN: secret(),
})
const origin = cfg.PUBLIC_ORIGIN
const beat: SpaceEvent = {
  sourceId: cfg.SOURCE_ID,
  version: 1,
  mode: 'live',
  eventId: 'beat',
  sequence: 1,
  observedAt: new Date().toISOString(),
  type: 'heartbeat',
  data: { observing: true },
}
const pending: Awaited<ReturnType<typeof buildApp>>[] = []
async function create(settings = cfg) {
  const app = await buildApp(settings, ':memory:')
  pending.push(app)
  const jar: Record<string, string> = {}
  async function post(route: string, payload: Record<string, unknown> = {}) {
    const result = await app.inject({
      method: 'POST',
      url: `/auth/${route}`,
      headers: { origin },
      cookies: { ...jar },
      payload,
    })
    for (const c of result.cookies) jar[c.name] = c.value
    return result
  }
  return { app, jar, post }
}
afterEach(async () => {
  vi.mocked(sendNotification).mockClear()
  vi.unstubAllGlobals()
  for (const a of pending.splice(0)) await a.close()
})

it('keeps the live stream open for unread counts and updates after a large snapshot', async () => {
  const { app, post, jar } = await create({ ...cfg, CHAT_BRIDGE_TOKEN: secret() })
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  const ingest = async (payload: SpaceEvent[]) => {
    const result = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
      payload,
    })
    expect(result.statusCode).toBe(204)
  }
  await ingest(
    Array.from({ length: 100 }, (_, i) => ({
      ...beat,
      type: 'task.snapshot',
      eventId: `task-${i}`,
      sequence: i + 1,
      data: {
        id: `card-${i}`,
        title: 'Checklist',
        status: 'done',
        priority: 1,
        steps: Array.from({ length: 8 }, () => ({
          at: beat.observedAt,
          kind: 'heartbeat' as const,
          note: 'Reviewing the documentation',
        })),
      },
    })),
  )
  // A real socket exercises Node's write high-water mark, unlike app.inject().
  const url = await app.listen({ host: '127.0.0.1', port: 0 })
  const response = await fetch(url + '/api/v1/live', {
    headers: { cookie: `space=${jar.space}` },
    signal: AbortSignal.timeout(5000),
  })
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  async function readThrough(frame: string) {
    while (!text.includes(frame)) {
      const { value, done } = await reader.read()
      expect(done, `Stream ended before ${frame}`).toBe(false)
      text += value
    }
  }
  try {
    await readThrough('event: unread\ndata: 0\n\n')
    expect(text.indexOf('event: unread')).toBeGreaterThan(64 * 1024)
    await ingest([{ ...beat, sequence: 101 }])
    await readThrough('event: update\ndata:')
    expect(text.match(/^event: \w+/gm)).toEqual(['event: snapshot', 'event: unread', 'event: update'])
  } finally {
    await reader.cancel()
  }
})

it('pushes only new confirmed requests and unread replies, never message or task text', async () => {
  const token = secret()
  const { app, post, jar } = await create({ ...cfg, CHAT_BRIDGE_TOKEN: token })
  const owner = async (url: string, payload?: object) => {
    const result = await app.inject({
      method: payload ? 'POST' : 'GET',
      url,
      headers: { origin },
      cookies: { ...jar },
      payload,
    })
    for (const c of result.cookies) jar[c.name] = c.value
    return result
  }
  const push = '/api/v1/push'
  const chat = '/api/v1/chat'
  const sub = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/test',
    keys: { p256dh: generateVAPIDKeys().publicKey, auth: randomBytes(16).toString('base64url') },
  }
  expect((await owner(push, sub)).statusCode).toBe(401)
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  const status = (await owner(push)).json()
  expect(status.subscribed).toBe(false)
  expect(status.publicKey).toHaveLength(87)
  expect(status.privateKey).toBeUndefined()
  expect(
    (await owner(push, { ...sub, endpoint: 'https://not-a-push-service.invalid/push' })).statusCode,
  ).toBe(400)
  expect((await owner(push, sub)).statusCode).toBe(200)
  expect((await owner(push)).json().subscribed).toBe(true)
  const send = (payload: object[]) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/events',
      payload,
      headers: { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` },
    })
  const now = new Date().toISOString()
  const base = { ...beat, observedAt: now }
  const agent = {
    ...base,
    eventId: 'profile',
    sequence: 2,
    type: 'agent.snapshot',
    agentId: 'a',
    data: {
      name: 'Private',
      state: { kind: 'working' },
      visitors: [],
      jobs: [],
      sessions: [],
      notices: [{ kind: 'question', since: now, label: 'Possible' }],
    },
  }
  await send([base, agent])
  expect(sendNotification).not.toHaveBeenCalled()
  const card = {
    ...base,
    eventId: 'card',
    sequence: 3,
    type: 'task.snapshot',
    data: {
      id: 't1',
      priority: 1,
      status: 'blocked',
      assignee: 'a',
      title: 'Private',
      input: { since: now, request: 'Private?' },
    },
  }
  expect((await send([card])).statusCode).toBe(204)
  await send([card, { ...card, eventId: 'refresh', sequence: 4 }])
  await send([{ ...base, eventId: 'blind', sequence: 5, data: { observing: false } }])
  await send([{ ...base, eventId: 'back', sequence: 6 }])
  const relay = (payload: object) =>
    app.inject({
      method: 'POST',
      url: chat + '/bridge',
      payload,
      headers: { authorization: `Bearer ${token}` },
    })
  await relay({ poll: true })
  const id = randomUUID()
  await owner(chat, { id, text: 'Private' })
  await relay({ poll: true })
  const answer = { id, status: 'answered', text: 'Private reply' }
  await relay(answer)
  await relay(answer)
  expect((await owner(chat)).json().messages[0].unread).toBe(true)
  expect((await owner(chat + '/read', { ids: [id] })).statusCode).toBe(200)
  expect((await owner(chat)).json().messages[0].unread).toBe(false)
  const wait = {
    ...agent,
    sequence: 7,
    eventId: 'prompt',
    data: { ...agent.data, state: { kind: 'waiting', urgency: 1, request: 'Private', since: now } },
  }
  await send([wait])
  await post('logout')
  await send([{ ...card, eventId: 'another', sequence: 8, data: { ...card.data, id: 't2' } }])
  expect(vi.mocked(sendNotification).mock.calls.map(([, body]) => JSON.parse(String(body)))).toEqual([
    { kind: 'request', count: 1 },
    { kind: 'chat', count: 2 },
    { kind: 'request', count: 2 },
  ])
})

it('requires a single persistent host bind and rejects unsafe Dockhand paths', () => {
  const compose = parse(readFileSync('docker-compose.yml', 'utf8'))
  const example = readFileSync('.env.example', 'utf8')
  expect(compose.volumes).toBeUndefined()
  expect(Object.keys(compose.services)).toEqual(['space'])
  const service = compose.services.space
  expect(service.volumes).toEqual([
    {
      type: 'bind',
      source: service.environment.DATA_PATH,
      target: '/data',
      bind: { create_host_path: false },
    },
  ])
  expect(service.environment.DATA_PATH).toMatch(/^\$\{DATA_PATH:\?/)
  expect(service.environment.AI_AGENT_SPACE_TAG).toBe('${AI_AGENT_SPACE_TAG:-latest}')
  expect(service.image).toBe(`ghcr.io/flux76hq/ai-agent-space:${service.environment.AI_AGENT_SPACE_TAG}`)
  expect(example).toMatch(/^AI_AGENT_SPACE_TAG=latest$/m)
  const path = example.match(/^DATA_PATH=(.+)$/m)![1]
  expect(validatePath(path)).toMatch(/^\/mnt\/user\/appdata\//)
  for (const bad of ['', 'data', './data', '/appdata/space', '/data', '/', '/mnt/../tmp/test'])
    expect(() => validatePath(bad)).toThrow(/DATA_PATH/)
})

it('only allows a scoped bearer to send validated live events, not to read', async () => {
  const { app } = await create()
  const headers = { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` }
  const url = '/api/v1/events'
  expect((await app.inject({ method: 'POST', url, payload: [] })).statusCode).toBe(401)
  expect((await app.inject({ method: 'POST', url, headers, payload: [] })).statusCode).toBe(204)
  for (const invalid of [{ mode: 'demo' }, { sourceId: 'wrong' }, { prompt: 'blocked' }]) {
    expect(
      (await app.inject({ method: 'POST', url, headers, payload: [beat, { ...beat, ...invalid }] }))
        .statusCode,
    ).toBe(400)
  }
  expect((await app.inject({ method: 'POST', url, headers, payload: [beat] })).statusCode).toBe(204)
  for (const path of ['/api/v1/live', '/api/version'])
    expect((await app.inject({ url: path, headers })).statusCode).toBe(401)
})

it('preserves state on disk across replacement, rejects replay, bounds transition history', () => {
  const folder = mkdtempSync(join(tmpdir(), 'space-test-'))
  try {
    const path = join(folder, 'space.sqlite')
    const store = openStore(path)
    store.append([beat])
    const agent: SpaceEvent = {
      ...beat,
      type: 'agent.snapshot',
      agentId: 'a',
      data: { name: 'A', state: { kind: 'idle' }, visitors: [], jobs: [], sessions: [] },
    }
    store.append(
      Array.from({ length: 505 }, (_, i) => ({ ...agent, sequence: i + 2, eventId: `e${i}` })),
    )
    store.db.close()
    const after = openStore(path)
    expect(after.append([beat, { ...agent, sequence: 3, eventId: 'old' }])).toEqual([])
    const events = after.read(cfg.SOURCE_ID)
    expect(events).toHaveLength(501)
    expect(events[0]).toEqual(beat)
    expect(events.at(-1)?.sequence).toBe(506)
    after.db.close()
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

it('isolates owner chat, claims each instruction once and removes expired history', async () => {
  const token = secret()
  const { app, post, jar } = await create({ ...cfg, CHAT_BRIDGE_TOKEN: token })
  const url = '/api/v1/chat'
  const bridge = (payload: object, key = token) =>
    app.inject({
      method: 'POST',
      url: url + '/bridge',
      payload,
      headers: { authorization: `Bearer ${key}` },
    })
  const send = (payload: object, from = origin) =>
    app.inject({
      method: 'POST',
      url,
      payload,
      headers: { origin: from },
      cookies: { ...jar },
    })
  const history = () => app.inject({ url, cookies: { ...jar } })
  const job = { id: randomUUID(), text: 'Hoe gaat het?' }
  expect((await send(job)).statusCode).toBe(401)
  expect((await bridge({ poll: true }, cfg.COLLECTOR_TOKEN)).statusCode).toBe(401)
  expect((await app.inject({ url, headers: { authorization: `Bearer ${token}` } })).statusCode).toBe(401)
  await post('setup', { key: cfg.SETUP_KEY })
  expect((await history()).statusCode).toBe(401)
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  expect((await send(job, 'https://other.invalid')).statusCode).toBe(403)
  expect((await bridge({ check: true })).json()).toEqual({ ok: true })
  expect((await send(job)).statusCode).toBe(503)
  await bridge({ poll: true })
  expect((await send({ ...job, profile: 'other' })).statusCode).toBe(400)
  const listening = bridge({ poll: true, wait: true }).then((response) => response.json())
  await new Promise((resolve) => setImmediate(resolve))
  expect((await send(job)).statusCode).toBe(202)
  expect((await send(job)).statusCode).toBe(200)
  const follow = { id: randomUUID(), text: 'Wat volgt hierna?' }
  expect((await send(follow)).statusCode).toBe(202)
  const claimed = await listening
  expect(claimed).toEqual({ ...job, thread: expect.any(String) })
  expect((await bridge({ poll: true })).json()).toEqual({})
  expect(
    (await bridge({ id: job.id, status: 'answered', text: 'Goed', reasoning: 'private' })).statusCode,
  ).toBe(400)
  const answer = { id: job.id, status: 'answered', text: 'Goed' }
  expect((await bridge(answer)).statusCode).toBe(200)
  expect((await bridge(answer)).statusCode).toBe(200)
  const at = (await history()).json().messages[0].at
  expect((await history()).json().messages[0]).toMatchObject({ ...job, reply: 'Goed' })
  expect((await bridge({ poll: true })).json()).toEqual({ ...follow, thread: claimed.thread })
  const later = { ...job, id: randomUUID() }
  expect((await send(later)).statusCode).toBe(202)
  expect((await bridge({ poll: true })).json()).toEqual({})
  const clock = vi.spyOn(Date, 'now')
  try {
    clock.mockReturnValue(at + 700000)
    expect((await history()).json().messages[1].status).toBe('unknown')
    expect((await history()).json().messages[2].status).toBe('expired')
    clock.mockReturnValue(at + 8 * 86400_000)
    expect((await history()).statusCode).toBe(401)
    await bridge({ poll: true })
    clock.mockRestore()
    expect((await history()).json().messages).toEqual([])
  } finally {
    clock.mockRestore()
  }
})

it('binds setup to the browser, requires MFA, prevents TOTP replay and last-method lockout', async () => {
  const { app, post, jar } = await create()
  const credentials = { username: 'owner', password: secret() }
  const canRead = async () => (await app.inject({ url: '/api/version', cookies: { ...jar } })).statusCode
  expect(
    (await app.inject({ method: 'POST', url: '/auth/setup', payload: { key: cfg.SETUP_KEY } }))
      .statusCode,
  ).toBe(403)
  expect((await post('setup', { key: cfg.SETUP_KEY })).statusCode).toBe(200)
  const enrollment = await post('password', credentials)
  const code = new TOTP({ secret: enrollment.json().secret }).generate()
  expect(await canRead()).toBe(401)
  expect(
    (await app.inject({ method: 'POST', url: '/auth/confirm', headers: { origin }, payload: { code } }))
      .statusCode,
  ).toBe(403)
  expect((await post('confirm', { code })).statusCode).toBe(200)
  expect(await canRead()).toBe(200)
  expect((await post('password-enabled', { enabled: false })).statusCode).toBe(403)
  expect((await post('logout')).statusCode).toBe(200)
  expect((await post('setup', { key: cfg.SETUP_KEY })).statusCode).toBe(403)
  expect((await post('password', credentials)).statusCode).toBe(200)
  expect(await canRead()).toBe(401)
  expect((await post('confirm', { code })).statusCode).toBe(403)
  expect(await canRead()).toBe(401)
})

it('rate limits setup attempts and refuses unsolicited external login responses', async () => {
  const { app, post } = await create()
  expect((await app.inject('/auth/callback?code=unexpected')).statusCode).toBe(403)
  expect((await post('passkey/verify')).statusCode).toBe(403)
  for (let i = 0; i < 20; i++) expect((await post('setup', { key: 'invalid' })).statusCode).toBe(403)
  expect((await post('setup', { key: 'invalid' })).statusCode).toBe(429)
})

it('binds the signed OIDC identity to setup and rejects mismatched responses or subjects', async () => {
  const issuer = 'https://issuer.example.org/application/o/space/'
  const client = 'space'
  const { app, jar, post } = await create({
    ...cfg,
    OIDC_ISSUER: issuer,
    OIDC_CLIENT_ID: client,
    OIDC_CLIENT_SECRET: secret(),
  })
  const keys = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const jwk = await exportJWK(keys.publicKey)
  let nonce = '',
    bad = ''
  vi.stubGlobal('fetch', async (url: URL | string) => {
    const endpoint = String(url)
    if (endpoint === issuer + '.well-known/openid-configuration')
      return Response.json({
        issuer,
        authorization_endpoint: issuer + 'authorize',
        token_endpoint: issuer + 'token',
        jwks_uri: issuer + 'keys',
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
      })
    if (endpoint === issuer + 'keys')
      return Response.json({ keys: [{ ...jwk, kid: 'key', alg: 'RS256' }] })
    if (endpoint !== issuer + 'token') throw Error('Unexpected provider URL')
    const token = await new SignJWT({ nonce: bad === 'nonce' ? 'different' : nonce })
      .setProtectedHeader({ alg: 'RS256', kid: 'key' })
      .setIssuedAt()
      .setExpirationTime('2m')
      .setSubject(bad === 'subject' ? 'stranger' : 'owner')
      .setIssuer(bad === 'issuer' ? origin : issuer)
      .setAudience(bad === 'audience' ? 'other' : client)
      .sign(bad === 'signature' ? other.privateKey : keys.privateKey)
    return Response.json({ access_token: 'fixture', token_type: 'Bearer', id_token: token })
  })
  async function attempt(mismatch: string) {
    bad = mismatch
    const transaction = await post('oidc')
    expect(transaction.statusCode).toBe(200)
    const params = new URL(transaction.json().url).searchParams
    expect(params.get('code_challenge_method')).toBe('S256')
    nonce = params.get('nonce')!
    const state = bad === 'state' ? 'different' : params.get('state')
    const result = await app.inject({
      url: `/auth/callback?code=fixture&state=${state}`,
      cookies: { ...jar },
    })
    for (const c of result.cookies) jar[c.name] = c.value
    return result.statusCode
  }
  expect((await post('oidc')).statusCode).toBe(403)
  await post('setup', { key: cfg.SETUP_KEY })
  expect(await attempt('')).toBe(302)
  await post('logout')
  for (const reason of ['state', 'nonce', 'signature', 'issuer', 'audience', 'subject']) {
    expect(await attempt(reason)).not.toBe(302)
    expect((await app.inject({ url: '/api/version', cookies: { ...jar } })).statusCode).toBe(401)
  }
  expect(await attempt('')).toBe(302)
})
