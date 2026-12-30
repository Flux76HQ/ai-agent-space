import type { FastifyInstance, FastifyRequest } from 'fastify'
import { unzipSync } from 'fflate'
import { parse } from 'yaml'

const repo = 'https://api.github.com/repos/Flux76HQ/wiki-for-agents'
const images = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
  ['svg', 'image/svg+xml'],
])

function article(path: string, bytes: Uint8Array) {
  const text = new TextDecoder().decode(bytes).replaceAll('\r\n', '\n')
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text)
  const fallback = { title: path.split('/').pop()!.slice(0, -3), description: '', body: text }
  if (!header) return fallback
  try {
    const meta = parse(header[1], { maxAliasCount: 0, schema: 'failsafe', logLevel: 'error' })
    return {
      title: typeof meta?.title === 'string' ? meta.title : fallback.title,
      description: typeof meta?.description === 'string' ? meta.description : '',
      body: text.slice(header[0].length),
    }
  } catch {
    console.warn('Wiki: invalid page metadata; showing source header')
    return fallback
  }
}

function snapshot(revision: string, zip: Uint8Array) {
  const pages = new Map<string, ReturnType<typeof article>>()
  const assets = new Map<string, Uint8Array>()
  let size = 0
  const entries = unzipSync(zip, {
    filter({ name, originalSize }) {
      if (!/^[^/]+\/agent-wiki\/.+\.(md|png|jpe?g|gif|webp|svg)$/i.test(name)) return false
      if (name.split('/').some((part) => !part || part === '.' || part === '..')) return false
      size += originalSize
      if (size > 64 * 1024 * 1024) throw Error('Wiki too large')
      return true
    },
  })
  for (const [name, bytes] of Object.entries(entries)) {
    const path = name.split('/').slice(2).join('/')
    if (/\.md$/i.test(path)) pages.set(path, article(path, bytes))
    else assets.set(path, bytes)
  }
  const index = Array.from(pages, ([path, page]) => ({ path, title: page.title }))
  return { revision, pages, assets, index }
}

export function installWiki(
  app: FastifyInstance,
  token: string,
  owner: (req: FastifyRequest) => boolean,
) {
  let cached: ReturnType<typeof snapshot> | undefined
  let pending: Promise<ReturnType<typeof snapshot>> | undefined
  async function github(path: string) {
    const response = await fetch(repo + path, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(20000),
    })
    if (!response.ok) throw Error(`GitHub HTTP ${response.status}`)
    return response
  }
  async function load() {
    const { sha } = await (await github('/commits/main')).json()
    if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw Error('Invalid wiki revision')
    if (cached?.revision === sha) return cached
    // A single pinned archive gives us all page titles without a GitHub request per file.
    const archive = await github('/zipball/' + sha)
    cached = snapshot(sha, new Uint8Array(await archive.arrayBuffer()))
    return cached
  }
  app.get<{ Querystring: { path?: string; revision?: string } }>(
    '/api/v1/wiki',
    async (req, res) => {
      if (!owner(req)) return res.code(401).send()
      if (!token) return res.code(503).send({ error: 'wiki_disabled' })
      const { path = 'home.md', revision } = req.query
      if (typeof path !== 'string') return res.code(400).send()
      const mime = images.get(path.split('.').pop()!.toLowerCase())
      if (mime) {
        const data = cached?.assets.get(path)
        if (!data || revision !== cached?.revision) return res.code(404).send()
        return res
          .header('Content-Security-Policy', "sandbox; default-src 'none'")
          .type(mime)
          .send(Buffer.from(data))
      }
      try {
        pending ??= load().finally(() => {
          pending = undefined
        })
        const wiki = await pending
        const page = wiki.pages.get(path)
        if (!page) return res.code(404).send()
        return { revision: wiki.revision, index: wiki.index, ...page }
      } catch (error) {
        console.error('Wiki unavailable:', error instanceof Error ? error.name : 'UnknownError')
        return res.code(502).send({ error: 'wiki_unavailable' })
      }
    },
  )
}
