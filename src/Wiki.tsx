import { memo, useEffect, useMemo, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeSlug from 'rehype-slug'
import { useLanguage } from './i18n'
import { request, sessionHeaders, sessionUrl } from './request'
import './wiki.css'

type Entry = { path: string; title: string }
type Article = {
  index: Entry[]
  revision: string
  title: string
  description: string
  body: string
}
type Heading = { id: string; title: string }
type Ask = { prepare: (text: string) => boolean; repository: string }
const home = '#wiki/home.md'
const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')
const link = (path: string) => '#wiki/' + encodePath(path)

function decode(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function target(value: string, path: string, revision: string, image: boolean) {
  if (!image && /^https?:\/\//i.test(value)) return value
  if (!value || /^(?:\/|\\|[a-z][\w+.-]*:)/i.test(value)) return undefined
  const base = new URL('/agent-wiki/' + encodePath(path), location.origin)
  const url = new URL(value, base)
  if (!url.pathname.startsWith('/agent-wiki/')) return undefined
  const file = decode(url.pathname.slice('/agent-wiki/'.length))
  if (image && /\.(png|jpe?g|gif|webp|svg)$/i.test(file))
    return sessionUrl(`/api/v1/wiki?path=${encodeURIComponent(file)}&revision=${revision}`)
  if (!image && /\.md$/i.test(file)) return link(file) + url.hash
  return undefined
}

function Tree({
  entries,
  current,
  prefix = '',
}: {
  entries: Entry[]
  current: string
  prefix?: string
}) {
  const folders = new Map<string, Entry[]>()
  const files: Entry[] = []
  for (const entry of entries) {
    const relative = entry.path.slice(prefix.length)
    const slash = relative.indexOf('/')
    if (slash < 0) files.push(entry)
    else {
      const folder = relative.slice(0, slash)
      if (!folders.has(folder)) folders.set(folder, [])
      folders.get(folder)!.push(entry)
    }
  }
  return (
    <>
      {files.map(({ path, title }) => (
        <a key={path} href={link(path)} aria-current={current === path ? 'page' : undefined}>
          {title}
        </a>
      ))}
      {Array.from(folders, ([folder, children]) => {
        const dir = prefix + folder + '/'
        const overview = dir + 'overzicht.md'
        return (
          <details key={dir} open={current.startsWith(dir)}>
            <summary>
              {children.some((e) => e.path === overview) ? (
                <a href={link(overview)}>{folder}</a>
              ) : (
                folder
              )}
            </summary>
            <Tree entries={children} current={current} prefix={dir} />
          </details>
        )
      })}
    </>
  )
}

type Match = Entry & { snippet: string }

const Navigation = memo(function Navigation({
  index,
  path,
  revision,
}: {
  index: Entry[]
  path: string
  revision: string
}) {
  const { t } = useLanguage()
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const [matches, setMatches] = useState<Match[]>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    setMatches(undefined)
    fail(false)
    if (!query) return
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const results = await request<Match[]>('/api/v1/wiki/search', { query })
        if (active) setMatches(results)
      } catch {
        if (active) fail(true)
      }
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, revision])
  return (
    <nav className="wiki-nav card" aria-label={t.wiki}>
      <input
        type="search"
        maxLength={160}
        aria-label={t.wikiSearch}
        placeholder={t.wikiSearch}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {!query ? (
        <Tree entries={index} current={path} />
      ) : failed ? (
        <p role="alert">{t.wikiSearchFailed}</p>
      ) : !matches ? (
        <p role="status">{t.wikiSearching}</p>
      ) : matches.length ? (
        <>
          <p role="status">{t.wikiMatches(matches.length)}</p>
          {matches.map((entry) => (
            <a
              key={entry.path}
              href={link(entry.path)}
              aria-current={path === entry.path ? 'page' : undefined}
            >
              <strong>{entry.title}</strong>
              <small>{entry.path}</small>
              {entry.snippet}
            </a>
          ))}
        </>
      ) : (
        <p>{t.wikiEmpty}</p>
      )}
    </nav>
  )
})

function Change({
  path,
  revision,
  headings,
  anchor,
  ask,
}: {
  path: string
  revision: string
  headings: Heading[]
  anchor: string
  ask: Ask
}) {
  const { t } = useLanguage()
  const [section, setSection] = useState(anchor)
  useEffect(() => setSection(anchor), [anchor])
  const [change, setChange] = useState('')
  const [blocked, setBlocked] = useState(false)
  const heading = headings.find((h) => h.id === section)
  const message = [
    t.wikiInstruction(ask.repository),
    `${t.wikiDocument}: agent-wiki/${path}`,
    `${t.wikiRevision}: ${revision}`,
    heading && `${t.wikiSection}: ${heading.title} (#${heading.id})`,
    `${t.wikiRequest}: ${change.trim()}`,
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <details className="wiki-change">
      <summary>{t.wikiAsk}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!change.trim() || message.length > 4000) return
          const prepared = ask.prepare(message)
          setBlocked(!prepared)
          if (prepared) setChange('')
        }}
      >
        <small>
          agent-wiki/{path} · {revision}
        </small>
        {headings.length > 0 && (
          <label>
            {t.wikiSection}
            <select value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">{t.wikiAll}</option>
              {headings.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t.wikiChange}
          <textarea rows={3} value={change} onChange={(e) => setChange(e.target.value)} />
        </label>
        {blocked && <p role="alert">{t.wikiDraft}</p>}
        {message.length > 4000 && <p role="alert">{t.wikiLength}</p>}
        <button disabled={!change.trim() || message.length > 4000}>{t.wikiPreview}</button>
      </form>
    </details>
  )
}

const Reader = memo(function Reader({
  page,
  path,
  anchor,
  ask,
}: {
  page: Article
  path: string
  anchor: string
  ask?: Ask
}) {
  const { t } = useLanguage()
  const body = useRef<HTMLDivElement>(null)
  const [headings, setHeadings] = useState<Heading[]>([])
  const markdown = useMemo(
    () => (
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSlug, { prefix: 'wiki-' }]]}
        urlTransform={(value, key) => target(value, path, page.revision, key === 'src')}
      >
        {page.body.replace(/^(> .+)\n\{\.is-warning\}$/gm, '$1')}
      </Markdown>
    ),
    [page, path],
  )
  useEffect(() => {
    setHeadings(
      Array.from(body.current!.querySelectorAll('[id^="wiki-"]'), (el) => ({
        id: el.id.slice(5),
        title: el.textContent ?? '',
      })),
    )
  }, [markdown])
  useEffect(() => {
    if (anchor) document.getElementById('wiki-' + anchor)?.scrollIntoView({ block: 'start' })
    else body.current!.closest('article')?.scrollTo(0, 0)
  }, [anchor, headings])
  const parts = path.split('/')
  return (
    <>
      <div className="wiki-crumb">
        <a href={home}>{t.wiki}</a>
        {parts.slice(0, -1).map((name, i) => {
          const overview = parts.slice(0, i + 1).join('/') + '/overzicht.md'
          return (
            <span key={overview}>
              {' '}
              /{' '}
              {page.index.some((e) => e.path === overview) ? (
                <a href={link(overview)}>{name}</a>
              ) : (
                name
              )}
            </span>
          )
        })}{' '}
        / {page.title}
      </div>
      <h1>{page.title}</h1>
      <p>{page.description}</p>
      {ask && (
        <Change
          path={path}
          revision={page.revision}
          headings={headings}
          anchor={anchor}
          ask={ask}
        />
      )}
      {headings.length > 1 && (
        <details className="wiki-toc">
          <summary>{t.wikiContents}</summary>
          {headings.map((h) => (
            <a key={h.id} href={link(path) + '#' + encodeURIComponent(h.id)}>
              {h.title}
            </a>
          ))}
        </details>
      )}
      <div className="wiki-body" ref={body}>
        {markdown}
      </div>
    </>
  )
})

export default function Wiki({ hash, ask }: { hash: string; ask?: Ask }) {
  const { t } = useLanguage()
  const [file, slug = ''] = hash.slice(6).split('#')
  const path = decode(file)
  const [refresh, reload] = useState(0)
  const [loaded, setLoaded] = useState<{ path: string; page: Article }>()
  const [error, fail] = useState<'' | 'wikiDisabled' | 'wikiMissing' | 'wikiFailed'>('')
  const [loading, wait] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    wait(true)
    fail('')
    async function read() {
      try {
        const response = await fetch('/api/v1/wiki?path=' + encodeURIComponent(path), {
          headers: sessionHeaders(),
          signal: controller.signal,
        })
        if (!response.ok) {
          fail(
            response.status === 503
              ? 'wikiDisabled'
              : response.status === 404
                ? 'wikiMissing'
                : 'wikiFailed',
          )
          return
        }
        const page: Article = await response.json()
        if (!controller.signal.aborted) setLoaded({ page, path })
      } catch {
        if (!controller.signal.aborted) fail('wikiFailed')
      } finally {
        if (!controller.signal.aborted) wait(false)
      }
    }
    void read()
    return () => controller.abort()
  }, [path, refresh])
  return (
    <section className="wiki">
      {loaded && (
        <Navigation index={loaded.page.index} path={path} revision={loaded.page.revision} />
      )}
      <article className="card">
        <button className="wiki-refresh" disabled={loading} onClick={() => reload(refresh + 1)}>
          {t.wikiRefresh}
        </button>
        {loading ? (
          <p role="status">{t.wikiLoading}</p>
        ) : error ? (
          <p role="alert">
            {t[error]} <a href={home}>{t.wiki}</a>
          </p>
        ) : (
          loaded?.path === path && (
            <Reader page={loaded.page} path={path} anchor={decode(slug)} ask={ask} />
          )
        )}
      </article>
    </section>
  )
}
