import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TOTP } from 'otpauth'
import { strToU8, zipSync } from 'fflate'
import { sendNotification, generateVAPIDKeys } from 'web-push'
import { parse } from 'yaml'
import { afterEach, expect, it, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { buildApp } from './app.ts'
import { config, validatePath } from './config.ts'
import { openStore } from './store.ts'
import { attachments } from './files.ts'
import { fileLimit } from '../src/files.ts'
import { presets } from '../src/people.ts'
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
async function create(settings = cfg, pwa = false) {
  const app = await buildApp(settings, ':memory:')
  pending.push(app)
  const jar: Record<string, string> = {}
  async function post(route: string, payload: Record<string, unknown> = {}) {
    const result = await app.inject({
      method: 'POST',
      url: `/auth/${route}`,
      headers: { origin, ...(pwa ? { 'x-space-mode': 'standalone' } : {}) },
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

it.each([false, true])('renews only standalone owner sessions on open (PWA: %s)', async (pwa) => {
  const { app, post, jar } = await create(cfg, pwa)
  const day = 86400_000
  const start = Date.now()
  const now = vi.spyOn(Date, 'now').mockReturnValue(start)
  try {
    await post('setup', { key: cfg.SETUP_KEY })
    expect((await post('open')).cookies).toHaveLength(0)
    const entry = await post('password', { username: 'owner', password: secret() })
    const login = await post('confirm', {
      code: new TOTP({ secret: entry.json().secret }).generate(),
    })
    const name = pwa ? 'space_pwa' : 'space'
    expect(login.cookies.find((c) => c.name === name)).toMatchObject({
      maxAge: (pwa ? 14 * day : day / 3) / 1000,
      httpOnly: true,
      secure: true,
    })
    const status = (standalone: boolean) =>
      app.inject({
        url: '/auth/status',
        cookies: { ...jar },
        headers: standalone ? { 'x-space-mode': 'standalone' } : {},
      })
    expect((await status(!pwa)).json().stage).toBe('login')
    now.mockReturnValue(start + (pwa ? 13 * day : day / 4))
    const open = await post('open')
    expect(open.json()).toMatchObject({ stage: 'owner', recent: false })
    expect(open.cookies.map((c) => c.maxAge)).toEqual(pwa ? [1209600] : [])
    now.mockReturnValue(start + 15 * day)
    expect((await status(pwa)).json().stage).toBe(pwa ? 'owner' : 'login')
    now.mockReturnValue(start + 27 * day)
    expect((await post('open')).json().stage).toBe('login')
  } finally {
    now.mockRestore()
  }
})

it('accepts only a GitHub repository name and a bare HTTPS origin for wiki links', () => {
  const settings = {
    ...cfg,
    WIKI_GITHUB_REPOSITORY: 'example/docs.v1',
    WIKI_GITHUB_TOKEN: secret(),
    WIKI_JS_ORIGIN: 'https://wiki.example.org:8443',
  }
  expect(config(settings)).toMatchObject(settings)
  for (const repository of [
    'https://example.org/docs',
    'example/..',
    'example/docs?ref=main',
    'owner/path/wiki',
  ]) {
    expect(() => config({ ...settings, WIKI_GITHUB_REPOSITORY: repository })).toThrow(
      /WIKI_GITHUB_REPOSITORY/,
    )
  }
  for (const origin of [
    'http://wiki.example.org',
    'https://wiki.example.org/pages',
    'https://user@wiki.example.org',
  ]) {
    expect(() => config({ ...settings, WIKI_JS_ORIGIN: origin })).toThrow(/WIKI_JS_ORIGIN/)
  }
})

it('keeps the portal available without sending a legacy wiki token to a default destination', async () => {
  const { app, post, jar } = await create({ ...cfg, WIKI_GITHUB_TOKEN: secret() })
  const github = vi.fn()
  vi.stubGlobal('fetch', github)
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  expect((await app.inject({ url: '/auth/status', cookies: jar })).json().wiki).toBeUndefined()
  const response = await app.inject({ url: '/api/v1/wiki', cookies: jar })
  expect(response.statusCode).toBe(503)
  expect(response.json()).toEqual({ error: 'wiki_disabled' })
  expect(github).not.toHaveBeenCalled()
})

it('restricts wiki reads to the owner and caches only the current wiki revision', async () => {
  const repository = 'example/guide'
  const wikiOrigin = 'https://wiki.example.org'
  const token = secret()
  const { app, post, jar } = await create({
    ...cfg,
    WIKI_GITHUB_TOKEN: token,
    WIKI_GITHUB_REPOSITORY: repository,
    WIKI_JS_ORIGIN: wikiOrigin,
  })
  const url = '/api/v1/wiki'
  const read = (path: string) => app.inject({ url: url + path, cookies: jar })
  const search = (query: string) =>
    app.inject({
      method: 'POST',
      url: url + '/search',
      cookies: jar,
      headers: { origin },
      payload: { query },
    })
  let sha = 'a'.repeat(40)
  let downloads = 0
  const github = vi.fn(async (uri: string) => {
    if (uri.endsWith('/commits/main')) return Response.json({ sha })
    if (!uri.endsWith('/zipball/' + sha)) return new Response(null, { status: 404 })
    downloads++
    return new Response(
      Buffer.from(
        zipSync({
          'repo/agent-wiki/home.md': strToU8(`---\ntitle: "Home"\ndescription: Start\n---\n${sha}`),
          'repo/agent-wiki/a/overzicht.md': strToU8('# A\nHerstel de database vanuit een kopie.'),
          'repo/agent-wiki/test.png': strToU8('image'),
          'repo/other.md': strToU8('outside'),
        }),
      ),
    )
  })
  vi.stubGlobal('fetch', github)
  expect((await app.inject('/auth/status')).json()).not.toHaveProperty('wiki')
  expect((await read('')).statusCode).toBe(401)
  expect((await search('database')).statusCode).toBe(401)
  expect(github).not.toHaveBeenCalled()
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  const status = await app.inject({ url: '/auth/status', cookies: jar })
  expect(status.json().wiki).toEqual({ repository, origin: wikiOrigin })
  expect(status.body).not.toContain(token)
  expect((await read('')).json()).toEqual({
    revision: sha,
    title: 'Home',
    description: 'Start',
    body: sha,
    index: [
      { path: 'home.md', title: 'Home' },
      { path: 'a/overzicht.md', title: 'overzicht' },
    ],
  })
  expect(github.mock.calls.map(([url]) => url)).toEqual([
    `https://api.github.com/repos/${repository}/commits/main`,
    `https://api.github.com/repos/${repository}/zipball/${sha}`,
  ])
  const calls = github.mock.calls.length
  expect((await search('KOPIE  a/overzicht database')).json()).toMatchObject([
    { path: 'a/overzicht.md', snippet: expect.stringContaining('Herstel de database') },
  ])
  expect((await search('start')).json()).toMatchObject([{ title: 'Home' }])
  expect((await search('database outside')).json()).toEqual([])
  expect((await search('   ')).statusCode).toBe(400)
  expect(github.mock.calls.length).toBe(calls)
  expect((await read('?path=../other.md')).statusCode).toBe(404)
  expect((await read('?path=test.png&revision=' + sha)).body).toBe('image')
  expect(downloads).toBe(1)
  sha = 'b'.repeat(40)
  expect((await read('')).json().body).toBe(sha)
  expect((await search('aaaa')).json()).toEqual([])
  expect((await search('bbbb')).json()).toMatchObject([{ title: 'Home' }])
  expect(downloads).toBe(2)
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
    expect(text.match(/^event: \w+/gm)).toEqual([
      'event: snapshot',
      'event: unread',
      'event: update',
    ])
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
  expect(
    vi.mocked(sendNotification).mock.calls.map(([, body]) => JSON.parse(String(body))),
  ).toEqual([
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
  expect(service.image).toBe(
    `ghcr.io/flux76hq/ai-agent-space:${service.environment.AI_AGENT_SPACE_TAG}`,
  )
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

it('exposes only owner-readable session history scoped to the agent and session', async () => {
  const { app, jar, post } = await create()
  const url = '/api/v1/session-steps?agent=a&session=one'
  const headers = { authorization: `Bearer ${cfg.COLLECTOR_TOKEN}` }
  expect((await app.inject({ url, headers })).statusCode).toBe(401)
  await post('setup', { key: cfg.SETUP_KEY })
  const login = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: login.json().secret }).generate() })
  const observedAt = new Date().toISOString()
  const event = (sequence: number, agentId: string, sessionId: string) => ({
    ...beat,
    observedAt,
    type: 'agent.snapshot',
    sequence,
    eventId: `s${sequence}`,
    agentId,
    data: {
      name: 'Agent',
      state: { kind: 'idle' },
      sessions: [],
      jobs: [],
      visitors: [],
      sessionStep: { at: observedAt, sessionId, kind: 'end', outcome: 'ok' },
    },
  })
  const send = (payload: object[]) =>
    app.inject({ url: '/api/v1/events', method: 'POST', headers, payload })
  const original = event(1, 'a', 'one')
  expect(
    (await send([original, event(2, 'a', 'two'), event(3, 'b', 'one'), original])).statusCode,
  ).toBe(204)
  const unsafe = event(4, 'a', 'one')
  expect(
    (
      await send([
        {
          ...unsafe,
          data: { ...unsafe.data, sessionStep: { ...unsafe.data.sessionStep, output: 'private' } },
        },
      ])
    ).statusCode,
  ).toBe(400)
  const logged = await app.inject({ url, cookies: jar })
  expect(logged.headers['cache-control']).toBe('no-store')
  expect(logged.json()).toEqual([{ ...original.data.sessionStep, sequence: 1 }])
  expect(
    (await app.inject({ url: '/api/v1/session-steps?agent=a', cookies: jar })).statusCode,
  ).toBe(400)
  expect(
    (await app.inject({ url, cookies: jar, method: 'POST', headers: { origin }, payload: {} }))
      .statusCode,
  ).toBe(404)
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
      data: {
        name: 'A',
        state: { kind: 'idle' },
        visitors: [],
        jobs: [],
        sessions: [],
        sessionStep: { sessionId: 'one', at: beat.observedAt, kind: 'end', outcome: 'ok' },
      },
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
    expect(after.sessionSteps(cfg.SOURCE_ID, 'a', 'one')).toHaveLength(200)
    expect(after.sessionSteps(cfg.SOURCE_ID, 'a', 'one')[0].sequence).toBe(506)
    expect(after.sessionSteps('other', 'a', 'one')).toEqual([])
    after.db.close()
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})

it('guards and persists the wardrobe with optimistic revision checks', async () => {
  const { app, jar, post } = await create()
  const url = '/api/v1/wardrobe'
  const data = {
    roles: [{ key: 'coder', style: presets.writer }],
    members: [{ id: 'a', seat: 1 }],
    projects: [{ id: randomUUID(), name: 'Studio', members: ['a', 'b'], manager: 'b' }],
    teamLogos: {
      security: `data:image/png;base64,${readFileSync('public/icon-192.png').toString('base64')}`,
    },
  }
  const save = (revision: number) =>
    app.inject({
      method: 'POST',
      url,
      payload: { revision, data },
      headers: { origin },
      cookies: { ...jar },
    })
  expect((await app.inject(url)).statusCode).toBe(401)
  expect((await save(0)).statusCode).toBe(401)
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  expect((await save(0)).statusCode).toBe(200)
  expect((await save(0)).statusCode).toBe(409)
  expect((await app.inject({ url, cookies: jar })).json()).toEqual({ revision: 1, data })
})

it('accepts up to 20 MiB in total and rejects renamed, active and unsafe files', () => {
  const data = Buffer.alloc(fileLimit, 65).toString('base64')
  expect(attachments.safeParse([{ name: 'large.txt', data }]).success).toBe(true)
  expect(
    attachments.safeParse([
      { name: 'large.txt', data },
      { name: 'note.md', data: 'YQ==' },
    ]).success,
  ).toBe(false)
  for (const name of ['../a.txt', 'a.js', 'a.svg', 'a.docm', 'a.pdf', 'a.png', 'a.docx'])
    expect(attachments.safeParse([{ name, data: 'YQ==' }]).success).toBe(false)
})

it('shares chat files in both directions only with a compatible bridge and the owner', async () => {
  const token = secret()
  const { app, jar, post } = await create({ ...cfg, CHAT_BRIDGE_TOKEN: token })
  const url = '/api/v1/chat'
  const relay = (payload: object) =>
    app.inject({
      method: 'POST',
      url: url + '/bridge',
      headers: { authorization: `Bearer ${token}` },
      payload,
    })
  await post('setup', { key: cfg.SETUP_KEY })
  const entry = await post('password', { username: 'owner', password: secret() })
  await post('confirm', { code: new TOTP({ secret: entry.json().secret }).generate() })
  const id = randomUUID()
  const input = {
    name: 'voorbeeld.png',
    data: readFileSync('public/icon-192.png').toString('base64'),
  }
  const output = { name: 'verslag.md', data: Buffer.from('Test report').toString('base64') }
  const send = (file: typeof input) =>
    app.inject({
      method: 'POST',
      url,
      cookies: { ...jar },
      headers: { origin },
      payload: { id, text: '', files: [file] },
    })
  await relay({ poll: true })
  expect((await send(input)).statusCode).toBe(409)
  await relay({ poll: true, files: true })
  expect((await send(input)).statusCode).toBe(202)
  expect((await send(input)).statusCode).toBe(200)
  expect((await send(output)).statusCode).toBe(409)
  expect((await relay({ poll: true })).json()).toEqual({})
  expect((await relay({ poll: true, files: true })).json().files).toEqual([input])
  for (let n = 0; n < 2; n++)
    expect((await relay({ id, status: 'answered', text: '', files: [output] })).statusCode).toBe(
      200,
    )
  const history = (await app.inject({ url, cookies: jar })).json().messages[0]
  expect(history.replyFiles).toHaveLength(1)
  for (const [ref, file] of [
    [history.files[0], input],
    [history.replyFiles[0], output],
  ]) {
    expect(ref.data).toBeUndefined()
    const path = `${url}/files/${ref.id}`
    expect(
      (await app.inject({ url: path, headers: { authorization: `Bearer ${token}` } })).statusCode,
    ).toBe(401)
    const download = await app.inject({ url: path, cookies: jar })
    expect(download.rawPayload.toString('base64')).toBe(file.data)
    expect(download.headers['content-disposition']).toContain(file.name)
  }
  const clock = vi.spyOn(Date, 'now').mockReturnValue(history.at + 8 * 86400000)
  try {
    await relay({ poll: true, files: true })
  } finally {
    clock.mockRestore()
  }
  expect(
    (await app.inject({ url: `${url}/files/${history.replyFiles[0].id}`, cookies: jar }))
      .statusCode,
  ).toBe(404)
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
  expect(
    (await app.inject({ url, headers: { authorization: `Bearer ${token}` } })).statusCode,
  ).toBe(401)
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
    (await bridge({ id: job.id, status: 'answered', text: 'Goed', reasoning: 'private' }))
      .statusCode,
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
  const canRead = async () =>
    (await app.inject({ url: '/api/version', cookies: { ...jar } })).statusCode
  expect(
    (await app.inject({ method: 'POST', url: '/auth/setup', payload: { key: cfg.SETUP_KEY } }))
      .statusCode,
  ).toBe(403)
  expect((await post('setup', { key: cfg.SETUP_KEY })).statusCode).toBe(200)
  const enrollment = await post('password', credentials)
  const code = new TOTP({ secret: enrollment.json().secret }).generate()
  expect(await canRead()).toBe(401)
  expect(
    (
      await app.inject({
        method: 'POST',
        url: '/auth/confirm',
        headers: { origin },
        payload: { code },
      })
    ).statusCode,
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
  for (let i = 0; i < 20; i++)
    expect((await post('setup', { key: 'invalid' })).statusCode).toBe(403)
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
