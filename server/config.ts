import { posix } from 'node:path'
import { z } from 'zod'

export function validatePath(value: string) {
  if (
    !posix.isAbsolute(value) ||
    posix.normalize(value) !== value ||
    /^\/(?:appdata|data|tmp|run|var\/run)(?:\/|$)/.test(value) ||
    value === '/'
  ) {
    throw Error(
      'Set DATA_PATH to a persistent absolute host directory, e.g. /mnt/user/appdata/ai-agent-space. Relative paths and RAM paths are unsafe.',
    )
  }
  return value
}
function origin(value: string) {
  const url = new URL(value)
  if (
    value !== url.origin ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
  )
    throw Error('PUBLIC_ORIGIN must be an HTTPS origin without a trailing slash')
  return value
}
export function config(env: NodeJS.ProcessEnv) {
  const schema = z.object({
    DATA_PATH: z.string(),
    PUBLIC_ORIGIN: z.string(),
    APP_KEY: z.string().regex(/^[0-9a-f]{64}$/i),
    SETUP_KEY: z.string().min(32).or(z.literal('')).default(''),
    COLLECTOR_TOKEN: z.string().min(32),
    WIKI_GITHUB_REPOSITORY: z
      .string()
      .trim()
      .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/(?!\.{1,2}$)[a-z0-9._-]{1,100})?$/i)
      .default(''),
    WIKI_GITHUB_TOKEN: z.string().trim().default(''),
    WIKI_JS_ORIGIN: z
      .string()
      .trim()
      .refine((value) => {
        if (!value) return true
        const url = URL.parse(value)
        return url?.protocol === 'https:' && url.origin === value
      })
      .default(''),
    CHAT_BRIDGE_TOKEN: z
      .string()
      .regex(/^(?:[a-f0-9]{64})?$/)
      .default(''),
    SOURCE_ID: z
      .string()
      .regex(/^[\w.-]{1,96}$/)
      .default('office'),
    AI_AGENT_SPACE_TAG: z.string().default('latest'),
    OFFICE_MODE: z.enum(['demo', 'live']).default('live'),
    OIDC_ISSUER: z.string().default(''),
    OIDC_CLIENT_ID: z.string().default(''),
    OIDC_CLIENT_SECRET: z.string().default(''),
  })
  const parsed = schema.safeParse(env)
  if (!parsed.success)
    throw Error(
      `Check required settings in .env: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`,
    )
  const cfg = parsed.data
  if (!!cfg.WIKI_GITHUB_REPOSITORY !== !!cfg.WIKI_GITHUB_TOKEN)
    console.warn(
      'Wiki disabled: set both WIKI_GITHUB_REPOSITORY and WIKI_GITHUB_TOKEN or leave both empty.',
    )
  validatePath(cfg.DATA_PATH)
  origin(cfg.PUBLIC_ORIGIN)
  if (new Set([cfg.APP_KEY, cfg.SETUP_KEY, cfg.COLLECTOR_TOKEN]).size !== 3)
    throw Error('Use distinct APP_KEY, SETUP_KEY and COLLECTOR_TOKEN')
  if (
    cfg.CHAT_BRIDGE_TOKEN &&
    [cfg.APP_KEY, cfg.SETUP_KEY, cfg.COLLECTOR_TOKEN, cfg.OIDC_CLIENT_SECRET].includes(
      cfg.CHAT_BRIDGE_TOKEN,
    )
  )
    throw Error('Generate a separate CHAT_BRIDGE_TOKEN with openssl rand -hex 32')
  if (cfg.OIDC_ISSUER || cfg.OIDC_CLIENT_ID || cfg.OIDC_CLIENT_SECRET) {
    if (!cfg.OIDC_ISSUER || !cfg.OIDC_CLIENT_ID || !cfg.OIDC_CLIENT_SECRET)
      throw Error('Provide all three OIDC settings or none')
    const url = new URL(cfg.OIDC_ISSUER)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
      throw Error('Invalid HTTPS OIDC issuer')
  }
  return cfg
}
export type Config = ReturnType<typeof config>

export function wikiLinks(cfg: Config) {
  if (!cfg.WIKI_GITHUB_REPOSITORY || !cfg.WIKI_GITHUB_TOKEN) return undefined
  return { repository: cfg.WIKI_GITHUB_REPOSITORY, origin: cfg.WIKI_JS_ORIGIN || undefined }
}
