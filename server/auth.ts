import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { hash, verify } from '@node-rs/argon2'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type WebAuthnCredential,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import * as oidc from 'openid-client'
import { Secret, TOTP } from 'otpauth'
import { z } from 'zod'
import { wikiLinks, type Config } from './config.ts'
import { buildId } from './release.ts'

const random = () => randomBytes(32).toString('base64url')
const digest = (s: string) => createHash('sha256').update(s).digest()
export const matches = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))
const fiveMinutes = 300_000
const sessionLength = 8 * 3600_000
const pwaLength = 14 * 86400_000
const pwaMode = (req: FastifyRequest) =>
  req.headers['x-space-mode'] === 'standalone' ||
  (req.routeOptions.url?.startsWith('/api/') === true &&
    (req.query as Record<string, unknown>).pwa === '1')
const sessionCookie = (pwa: boolean) => (pwa ? 'space_pwa' : 'space')
const username = z.string().trim().min(1).max(80)
const login = z.strictObject({ username, password: z.string().min(12).max(256) })
const key = z.strictObject({ key: z.string().max(256) })
type Local = { name: string; hash: string; secret: string; last: number; enabled: boolean }
type Owner = {
  local?: Local
  passkey?: { id: string; publicKey: string; counter: number }
  oidc?: { issuer: string; subject: string; client: string }
}
interface Grant {
  type: 'setup' | 'owner'
  id: string
  created: number
  expires: number
  pwa: boolean
}
interface Flow {
  pwa: boolean
  expires: number
  grant?: Grant
  factor?: Local
  challenge?: string
  provider?: oidc.Configuration
  nonce?: string
  state?: string
  verifier?: string
}
export function encrypt(secret: string, key: Buffer) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  return Buffer.concat([iv, cipher.update(secret), cipher.final(), cipher.getAuthTag()]).toString(
    'base64',
  )
}
export function decrypt(value: string, key: Buffer) {
  const data = Buffer.from(value, 'base64')
  const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  cipher.setAuthTag(data.subarray(-16))
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString()
}
function factor(name: string, secret: string) {
  return new TOTP({ issuer: 'AI Agent Space', label: name, secret: Secret.fromBase32(secret) })
}

export function installAuth(
  app: FastifyInstance,
  db: DatabaseSync,
  cfg: Config,
  forgetDevice: (req: FastifyRequest, res: FastifyReply) => void,
) {
  const origin = cfg.PUBLIC_ORIGIN,
    rpID = new URL(origin).hostname
  const encryptionKey = Buffer.from(cfg.APP_KEY, 'hex')
  const callback = origin + '/auth/callback'
  const cookie = {
    httpOnly: true,
    secure: origin.startsWith('https:'),
    sameSite: 'lax' as const,
    path: '/',
  }
  const grants = new Map<string, Grant>(),
    flows = new Map<string, Flow>()
  const read = () => {
    const row = db.prepare('SELECT profile FROM owner WHERE id=1').get()
    return row ? (JSON.parse(String(row.profile)) as Owner) : undefined
  }
  if (!read() && !cfg.SETUP_KEY) throw Error('Set SETUP_KEY in .env for initial setup')
  const save = (owner: Owner) =>
    db.prepare('UPDATE owner SET profile=? WHERE id=1').run(JSON.stringify(owner))
  const valid = (g?: Grant) =>
    !!g &&
    grants.get(g.id) === g &&
    Date.now() < g.expires
  function grant(req: FastifyRequest, pwa = pwaMode(req)) {
    const g = grants.get(req.cookies[sessionCookie(pwa)] ?? '')
    return g?.pwa === pwa && valid(g) ? g : undefined
  }
  function issue(req: FastifyRequest, res: FastifyReply, type: Grant['type'], pwa = pwaMode(req)) {
    const name = sessionCookie(pwa)
    grants.delete(req.cookies[name] ?? '')
    const id = random()
    const created = Date.now()
    const ttl = type === 'setup' ? fiveMinutes : pwa ? pwaLength : sessionLength
    grants.set(id, { id, type, created, pwa, expires: created + ttl })
    res.setCookie(name, id, { ...cookie, maxAge: ttl / 1000 })
    return { ok: true }
  }
  function begin(req: FastifyRequest, res: FastifyReply, fields: Partial<Flow>) {
    const id = random()
    flows.delete(req.cookies.flow ?? '')
    flows.set(id, { ...fields, pwa: pwaMode(req), expires: Date.now() + fiveMinutes })
    res.setCookie('flow', id, { ...cookie, maxAge: 300 })
  }
  function consume(req: FastifyRequest, res: FastifyReply) {
    const id = req.cookies.flow ?? ''
    const f = flows.get(id)
    flows.delete(id)
    res.clearCookie('flow', cookie)
    if (!f || f.expires < Date.now() || (f.grant && grant(req, f.pwa) !== f.grant)) return
    return f
  }
  function canEnroll(g: Grant | undefined) {
    return (
      g && valid(g) && Date.now() - g.created < fiveMinutes && (g.type === 'setup' ? !read() : !!read())
    )
  }
  function denied(res: FastifyReply) {
    return res.code(403).send({ error: 'denied' })
  }
  function enroll(req: FastifyRequest, res: FastifyReply, g: Grant, method: Owner) {
    if (!canEnroll(g)) return denied(res)
    if (g.type === 'setup') {
      db.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify(method))
      grants.clear()
      flows.clear()
      return issue(req, res, 'owner', g.pwa)
    }
    const current = read()!
    if (Object.keys(method).some((k) => Object.hasOwn(current, k))) return denied(res)
    save({ ...current, ...method })
    return { ok: true }
  }
  const linked = (user?: Owner) =>
    Boolean(
      cfg.OIDC_ISSUER &&
      user?.oidc?.issuer === cfg.OIDC_ISSUER &&
      user.oidc.client === cfg.OIDC_CLIENT_ID,
    )
  const authenticated = (req: FastifyRequest) => grant(req)?.type === 'owner'
  const cleanup = setInterval(() => {
    for (const [id, g] of grants) if (!valid(g)) grants.delete(id)
    for (const [id, f] of flows) if (f.expires < Date.now()) flows.delete(id)
  }, 60000)
  cleanup.unref()
  app.addHook('onClose', async () => {
    clearInterval(cleanup)
  })
  function status(req: FastifyRequest) {
    const g = grant(req),
      user = read()
    const canSetup = !user && g?.type === 'setup'
    const signedIn = authenticated(req)
    return {
      build: buildId,
      stage: signedIn ? 'owner' : canSetup ? 'enroll' : user ? 'login' : 'setup',
      oidc: !!cfg.OIDC_ISSUER && (canSetup || (signedIn && !user?.oidc) || linked(user)),
      password: !!user?.local?.enabled,
      passkey: !!user?.passkey,
      ...(signedIn
        ? {
            local: !!user?.local,
            linked: linked(user),
            recent: canEnroll(g),
            demo: cfg.OFFICE_MODE === 'demo',
            chat: cfg.OFFICE_MODE === 'live' && !!cfg.CHAT_BRIDGE_TOKEN,
            wiki: wikiLinks(cfg),
            beta: cfg.AI_AGENT_SPACE_TAG.includes('beta'),
          }
        : {}),
    }
  }
  app.get('/auth/status', async (req) => status(req))
  app.post('/auth/open', async (req, res) => {
    const g = grant(req)
    if (g?.pwa && g.type === 'owner') {
      g.expires = Date.now() + pwaLength
      res.setCookie(sessionCookie(true), g.id, { ...cookie, maxAge: pwaLength / 1000 })
    }
    return status(req)
  })
  app.post('/auth/setup', async (req, res) => {
    const input = key.safeParse(req.body)
    if (read() || !cfg.SETUP_KEY || !input.success || !matches(input.data.key, cfg.SETUP_KEY))
      return denied(res)
    return issue(req, res, 'setup')
  })
  app.post('/auth/logout', async (req, res) => {
    forgetDevice(req, res)
    const name = sessionCookie(pwaMode(req))
    grants.delete(req.cookies[name] ?? '')
    flows.delete(req.cookies.flow ?? '')
    res.clearCookie(name, cookie).clearCookie('flow', cookie)
    return { ok: true }
  })
  app.post('/auth/password', async (req, res) => {
    const input = login.safeParse(req.body)
    if (!input.success) return denied(res)
    const g = grant(req),
      owner = read()
    const { username: name, password } = input.data
    if (g) {
      if (!canEnroll(g) || owner?.local) return denied(res)
      const secret = new Secret({ size: 20 }).base32
      const local = {
        name,
        hash: await hash(password),
        secret: encrypt(secret, encryptionKey),
        last: -1,
        enabled: true,
      }
      begin(req, res, { grant: g, factor: local })
      return { uri: factor(name, secret).toString(), secret }
    }
    if (
      !owner?.local?.enabled ||
      !matches(name, owner.local.name) ||
      !(await verify(owner.local.hash, password))
    )
      return denied(res)
    begin(req, res, { factor: owner.local })
    return { ok: true }
  })
  app.post('/auth/confirm', async (req, res) => {
    const f = consume(req, res)
    const input = z.strictObject({ code: z.string().regex(/^\d{6}$/) }).safeParse(req.body)
    if (!f?.factor || !input.success) return denied(res)
    const owner = read(),
      local = f.grant ? f.factor : owner?.local
    if (!local?.enabled || local.hash !== f.factor.hash) return denied(res)
    const otp = factor(local.name, decrypt(local.secret, encryptionKey))
    const timestamp = Date.now()
    const offset = otp.validate({ token: input.data.code, timestamp, window: 1 })
    if (offset === null) return denied(res)
    const counter = otp.counter({ timestamp }) + offset
    if (counter <= local.last) return denied(res)
    local.last = counter
    if (f.grant) return enroll(req, res, f.grant, { local })
    save({ ...owner, local })
    return issue(req, res, 'owner', f.pwa)
  })
  app.post('/auth/password-enabled', async (req, res) => {
    const g = grant(req),
      owner = read()
    const input = z.strictObject({ enabled: z.boolean() }).safeParse(req.body)
    if (g?.type !== 'owner' || !canEnroll(g) || !owner?.local || !input.success) return denied(res)
    if (!input.data.enabled && !owner.passkey && !linked(owner)) return denied(res)
    owner.local.enabled = input.data.enabled
    save(owner)
    for (const [id, f] of flows) if (f.factor) flows.delete(id)
    return { ok: true }
  })
  app.post('/auth/passkey', async (req, res) => {
    const g = grant(req),
      owner = read()
    if (g ? !canEnroll(g) || owner?.passkey : !owner?.passkey) return denied(res)
    const options = g
      ? await generateRegistrationOptions({
          rpID,
          rpName: 'AI Agent Space',
          userName: 'owner',
          authenticatorSelection: { userVerification: 'required' },
        })
      : await generateAuthenticationOptions({
          rpID,
          userVerification: 'required',
          allowCredentials: [{ id: owner!.passkey!.id }],
        })
    begin(req, res, { grant: g, challenge: options.challenge })
    return options
  })
  app.post('/auth/passkey/verify', async (req, res) => {
    const f = consume(req, res)
    if (!f?.challenge) return denied(res)
    const check = {
      expectedChallenge: f.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    }
    if (f.grant) {
      const result = await verifyRegistrationResponse({
        ...check,
        response: req.body as RegistrationResponseJSON,
      })
      if (!result.verified || !result.registrationInfo) return denied(res)
      const { id, publicKey, counter } = result.registrationInfo.credential
      return enroll(req, res, f.grant, {
        passkey: { id, publicKey: Buffer.from(publicKey).toString('base64'), counter },
      })
    }
    const saved = read()?.passkey
    if (!saved || (req.body as AuthenticationResponseJSON)?.id !== saved.id) return denied(res)
    const credential: WebAuthnCredential = {
      ...saved,
      publicKey: Buffer.from(saved.publicKey, 'base64'),
    }
    const result = await verifyAuthenticationResponse({
      ...check,
      response: req.body as AuthenticationResponseJSON,
      credential,
    })
    const owner = read()
    if (!result.verified || !owner?.passkey || owner.passkey.counter !== saved.counter)
      return denied(res)
    owner.passkey.counter = result.authenticationInfo.newCounter
    save(owner)
    return issue(req, res, 'owner', f.pwa)
  })
  app.post('/auth/oidc', async (req, res) => {
    const g = grant(req),
      owner = read()
    if (!cfg.OIDC_ISSUER || (g ? !canEnroll(g) || owner?.oidc : !linked(owner))) return denied(res)
    const provider = await oidc.discovery(
      new URL(cfg.OIDC_ISSUER),
      cfg.OIDC_CLIENT_ID,
      cfg.OIDC_CLIENT_SECRET,
      undefined,
      { timeout: 10 },
    )
    oidc.enableNonRepudiationChecks(provider)
    const state = oidc.randomState(),
      nonce = oidc.randomNonce(),
      verifier = oidc.randomPKCECodeVerifier()
    const url = oidc.buildAuthorizationUrl(provider, {
      scope: 'openid',
      redirect_uri: callback,
      state,
      nonce,
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: 'S256',
    })
    if (url.protocol !== 'https:') return denied(res)
    begin(req, res, { grant: g, provider, state, nonce, verifier })
    return { url: url.href }
  })
  app.get('/auth/callback', async (req, res) => {
    const f = consume(req, res)
    if (!f?.provider || !f.nonce || !f.state || !f.verifier) return denied(res)
    const url = new URL(callback)
    url.search = new URL(req.url, origin).search
    const tokens = await oidc
      .authorizationCodeGrant(f.provider, url, {
        expectedState: f.state,
        expectedNonce: f.nonce,
        pkceCodeVerifier: f.verifier,
        idTokenExpected: true,
      })
      .catch((error: unknown) => {
        console.warn('OIDC callback rejected', error instanceof Error ? error.name : 'ProviderError')
        return undefined
      })
    if (!tokens) return denied(res)
    const claims = tokens.claims()
    if (!claims?.sub || claims.iss !== cfg.OIDC_ISSUER) return denied(res)
    if (f.grant) {
      enroll(req, res, f.grant, {
        oidc: { issuer: claims.iss, subject: claims.sub, client: cfg.OIDC_CLIENT_ID },
      })
      if (res.sent) return
    } else {
      const owner = read()
      if (!linked(owner) || owner?.oidc?.subject !== claims.sub) return denied(res)
      issue(req, res, 'owner', f.pwa)
    }
    return res.redirect('/')
  })
  return authenticated
}
