import type { FastifyInstance, FastifyRequest } from 'fastify'
import { unzipSync } from 'fflate'
import { parse } from 'yaml'
import { z } from 'zod'
import { wikiLinks, type Config } from './config.ts'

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
  const documents = index.map(({ path, title }) => {
    const page = pages.get(path)!
    const text = `${page.description} ${page.body}`.replace(/\s+/g, ' ').trim()
    return { path, title, text, lower: text.toLowerCase(), label: `${title} ${path}`.toLowerCase() }
  })
  function search(query: string) {
    const terms = query.toLowerCase().split(/\s+/)
    const results = []
    for (const { path, title, label, text, lower } of documents) {
      const content = terms.filter((term) => !label.includes(term))
      if (!content.every((term) => lower.includes(term))) continue
      const position = lower.indexOf(content[0] ?? terms[0])
      const start = Math.max(0, position - 45)
      const end = Math.max(start + 150, position + (content[0] ?? terms[0]).length)
      const snippet = (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '')
      results.push({ path, title, snippet, rank: content.length })
    }
    return results.sort((a, b) => a.rank - b.rank)
  }
  return { revision, pages, assets, index, search }
}

export function installWiki(
  app: FastifyInstance,
  cfg: Config,
  owner: (req: FastifyRequest) => boolean,
) {
  const wiki = wikiLinks(cfg)
  let cached: ReturnType<typeof snapshot> | undefined
  let pending: Promise<ReturnType<typeof snapshot>> | undefined
  async function github(path: string) {
    if (!wiki) throw Error('Wiki disabled')
    const response = await fetch(`https://api.github.com/repos/${wiki.repository}${path}`, {
      headers: { Authorization: `Bearer ${cfg.WIKI_GITHUB_TOKEN}` },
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
  const searchInput = z.object({ query: z.string().trim().min(1).max(160) })
  app.post('/api/v1/wiki/search', async (req, res) => {
    if (!owner(req)) return res.code(401).send()
    const input = searchInput.safeParse(req.body)
    if (!input.success) return res.code(400).send()
    if (!cached) return res.code(503).send({ error: 'wiki_not_loaded' })
    return cached.search(input.data.query)
  })
  app.get<{ Querystring: { path?: string; revision?: string } }>(
    '/api/v1/wiki',
    async (req, res) => {
      if (!owner(req)) return res.code(401).send()
      if (!wiki) return res.code(503).send({ error: 'wiki_disabled' })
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
        const current = await pending
        const page = current.pages.get(path)
        if (!page) return res.code(404).send()
        return { revision: current.revision, index: current.index, ...page }
      } catch (error) {
        console.error('Wiki unavailable:', error instanceof Error ? error.name : 'UnknownError')
        return res.code(502).send({ error: 'wiki_unavailable' })
      }
    },
  )
}
