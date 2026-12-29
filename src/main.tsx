import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  Boxes,
  Box,
  CalendarClock,
  Check,
  ChevronRight,
  Clock3,
  Hand,
  History,
  List,
  MessageCircleQuestion,
  Moon,
  Radio,
  Sun,
  Unplug,
  Users,
  Settings,
  X,
} from 'lucide-react'
import type { Agent, OfficeView } from './events'
import { Access, Account, type Session } from './Account'
import { useFeed } from './feed'
import { Views, pages, type Page } from './Views'
import { Status } from './Status'
import { describe, hour, t, time } from './nl'
import { look } from './people'
import { scenarios, type Scenario } from './simulator'
import './style.css'

const Office = lazy(() => import('./office/Office'))

function Portrait({ id }: { id: string }) {
  const { hair, skin, shirt, style } = look(id)
  return (
    <svg className="portrait" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="22" fill={shirt} opacity=".21" />
      {style % 2 === 1 && <rect x="7" width="30" y="8" height="29" rx="12" fill={hair} />}
      <ellipse cx="22" cy="44" rx="17" ry="12" fill={shirt} />
      <rect x="10" y="10" width="24" height="25" rx="11" fill={skin} />
      <path d="M9 23 Q4 5 21 5 Q37 4 35 23 L30 17 Q26 18 18 14 L12 20Z" fill={hair} />
      {(style === 1 || style === 5) && <circle cx="28" cy="7" r="6" fill={hair} />}
      {style === 6 && <path fill={shirt} d="M8 15Q8 2 22 2T36 15Z M9 14H38V17H9Z" />}
      {(style === 2 || style === 4) && (
        <path
          d="M8 22V18a14 14 0 0 1 28 0v4M8 19v8m28-8v8"
          stroke="var(--cp-text)"
          strokeWidth="3"
          fill="none"
        />
      )}
      {[17, 27].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="23" rx="1.6" ry="2.1" fill={hair} />
          {style % 3 === 0 && (
            <circle cx={x} cy="23" r="4.6" stroke={hair} fill="none" strokeWidth="1.6" />
          )}
        </g>
      ))}
      <path d="M20 29q2 2 4 0" fill="none" stroke={hair} strokeLinecap="round" />
    </svg>
  )
}

function Summary({ data }: { data: OfficeView }) {
  const s = data.totals
  return (
    <div className="summary" aria-label={t.today}>
      {t.totals.map((label, i) => (
        <div key={label}>
          <b>{[s?.done, s?.running, s?.failed, s?.waiting][i] ?? '—'}</b>
          {label}
        </div>
      ))}
    </div>
  )
}

function NoticeList({
  title,
  items,
  open,
}: {
  title: string
  items: OfficeView['questions']
  open: (id: string) => void
}) {
  if (!items.length) return null
  return (
    <div className="notice-list">
      <h3>
        {title}
        <span className="count">{items.length}</span>
      </h3>
      {items.map(({ agent, since, label, stale, kind }) => (
        <button key={agent.id} className="notice-link" onClick={() => open(agent.id)}>
          <span className="row">
            {kind === 'question' ? <MessageCircleQuestion size={16} /> : <History size={16} />}
            <strong className="grow">{agent.name}</strong>
            <small>
              {stale && `${t.state.stale} · `}
              {time(since)}
            </small>
          </span>
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}

function Details({ a, agents, close }: { a: Agent; agents: Agent[]; close: () => void }) {
  const exit = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    exit.current?.focus()
  }, [a.id])
  const { state } = a
  const target = state.kind === 'handoff' && agents.find((other) => other.id === state.target)
  return (
    <aside className="details card" aria-label={a.name}>
      <div className="row">
        <Portrait id={a.id} />
        <div className="grow">
          <h2>{a.name}</h2>
          {a.role ?? t.role}
        </div>
        <button className="icon" aria-label={t.close} onClick={close} ref={exit}>
          <X />
        </button>
      </div>
      <section>
        <h3>{t.task}</h3>
        <strong>{a.task ?? (state.kind === 'idle' ? t.none : t.unavailable)}</strong>
        <div className="row">
          <Status state={state} />
          {target && t.handoff(target.name)}
        </div>
        {state.kind === 'waiting' && <p className="notice">{state.request}</p>}
        {a.notices?.map(({ kind, label, since }) => (
          <div className="notice-link" key={kind}>
            <strong>{label}</strong> · {time(since)}
            <small>{kind === 'question' ? t.questionInfo : t.inputInfo}</small>
          </div>
        ))}
        {a.visitors.length > 0 && (
          <p>
            {t.visitors}: {a.visitors.map((v) => v.role).join(', ')}
          </p>
        )}
        <small>
          {t.observed} · {time(a.observedAt)}
        </small>
      </section>
      <section>
        <h3>
          <Radio />
          {t.activity}
        </h3>
        {a.activity.map((e) => (
          <div key={e.at} className="line">
            <Status state={e.state} />
            <time>{time(e.at)}</time>
          </div>
        ))}
      </section>
      <section>
        <h3>
          <History />
          {t.sessions}
        </h3>
        {a.sessions.map((s) => (
          <div key={s.id} className="line">
            {s.title}
            <time>{time(s.at)}</time>
          </div>
        ))}
        {!a.sessions.length && t.none}
      </section>
      <section className="metadata">
        <div>
          {t.model}
          <strong>{a.model ?? t.unavailable}</strong>
        </div>
        <div>
          {t.tokens}
          <strong>{a.tokens?.toLocaleString('nl-NL') ?? '—'}</strong>
        </div>
      </section>
      <section>
        <h3>{t.error}</h3>
        {a.lastError ?? t.none}
      </section>
      <section>
        <h3>
          <CalendarClock />
          {t.jobs}
        </h3>
        {!a.jobs.length && t.none}
        {a.jobs.map((job) => (
          <div key={job.name}>
            <div className="line">
              {job.name}
              <time>
                {t.next} · {time(job.next)}
              </time>
            </div>
            <small>
              {t.result}:{' '}
              {job.result === 'ok' ? t.ok : job.result === 'error' ? t.failed : t.unavailable}
            </small>
          </div>
        ))}
      </section>
    </aside>
  )
}

function useMedia(query: string) {
  const [on, set] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const change = () => set(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [query])
  return on
}

function App({ session }: { session?: Session }) {
  const [scenario, setScenario] = useState<Scenario>('live')
  const demo = session ? !!session.demo : import.meta.env.DEV
  const { data, now, disconnected } = useFeed(demo, scenario)
  const settings = useRef<HTMLDialogElement>(null)
  const [focus, select] = useState<string>()
  const lastFocus = useRef<HTMLElement | null>(null)
  const [page, go] = useState<Page>(() => (matchMedia('(max-width: 720px)').matches ? 'list' : 'office'))
  const [failed, setFailed] = useState(false)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const selected = data.agents.find((a) => a.id === focus)
  const flat = page !== 'office' || failed
  function navigate(next: Page) {
    select(undefined)
    go(next)
  }
  function open(id: string) {
    if (document.activeElement instanceof HTMLElement) lastFocus.current = document.activeElement
    select(id)
  }
  function close() {
    select(undefined)
    lastFocus.current?.focus()
  }
  const DayIcon = hour(now) >= 7 && hour(now) < 19 ? Sun : Moon
  return (
    <main
      className={flat ? 'flat' : ''}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && selected && !settings.current?.open) close()
      }}
    >
      <header>
        <div className="brand">
          <span className="logo">
            <Boxes size={25} />
          </span>
          <h1>{t.title}</h1>
          {demo && <span className="demo">{t.demo}</span>}
          {session?.beta && <span className="demo">{t.beta}</span>}
        </div>
        <div className="toggle">
          <button aria-pressed={!flat} disabled={failed} onClick={() => navigate('office')}>
            <Box />
            {t.office}
          </button>
          <button
            aria-pressed={page === 'list' || (page === 'office' && failed)}
            onClick={() => navigate('list')}
          >
            <List />
            {t.list}
          </button>
          {pages.slice(2).map((p) => (
            <button key={p} aria-pressed={page === p} onClick={() => navigate(p)}>
              {t[p]}
            </button>
          ))}
        </div>
        <div className="actions row">
          <div className="clock">
            <DayIcon size={20} />
            <span>{t.city}</span>
            <b>{time(now)}</b>
          </div>
          {session && (
            <button
              className="icon"
              aria-label={t.account}
              onClick={() => settings.current?.showModal()}
            >
              <Settings />
            </button>
          )}
        </div>
      </header>
      {session && (
        <dialog className="settings" ref={settings}>
          <Account session={session} close={() => settings.current?.close()} />
        </dialog>
      )}
      {disconnected && (
        <p className="notice" role="alert">
          {t.transport}
        </p>
      )}
      <div className="workspace">
        <aside className="rail">
          <section className="attention card" aria-live="polite">
            <h2>
              <Bell />
              {t.needs}
              <span className="count">{data.connection === 'ok' ? data.needs.length : '—'}</span>
            </h2>
            {data.connection !== 'ok' ? (
              <p role="alert">
                <Unplug />
                {t.connection[data.connection]}
              </p>
            ) : data.needs.length ? (
              data.needs.map(({ agent: a, since, request }) => (
                <button key={a.id} className="request" onClick={() => open(a.id)}>
                  <div className="row">
                    <Hand size={16} />
                    <strong>{a.name}</strong>
                    <small>{t.ago(Math.max(0, Math.floor((now - Date.parse(since)) / 60000)))}</small>
                  </div>
                  <div>{request}</div>
                </button>
              ))
            ) : (
              <p>
                <Check />
                {t.clear}
              </p>
            )}
            <NoticeList title={t.questions} items={data.questions} open={open} />
            <NoticeList title={t.unconfirmed} items={data.unconfirmed} open={open} />
          </section>
          <section className="roster card">
            <h2>
              <Users />
              {t.team}
              <span className="count">{data.agents.length}</span>
            </h2>
            <div className="members">
              {data.agents.map((a) => (
                <button key={a.id} aria-pressed={a.id === focus} onClick={() => open(a.id)}>
                  <Portrait id={a.id} />
                  <span className="grow">
                    <span className="line">
                      <strong title={a.role}>{a.name}</strong>
                      <Status state={a.state} />
                    </span>
                    <small>
                      {a.state.kind === 'stale'
                        ? `${t.observed} · ${time(a.observedAt)}`
                        : (a.task ?? a.role)}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </section>
          {demo && (
            <label className="scenario">
              <Clock3 size={15} />
              {t.scenario}
              <select
                value={scenario}
                onChange={(e) => {
                  const option = scenarios.find((s) => s === e.target.value)
                  if (option) {
                    select(undefined)
                    setScenario(option)
                  }
                }}
              >
                {scenarios.map((s) => (
                  <option key={s} value={s}>
                    {t[s]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </aside>
        {page !== 'office' && page !== 'list' ? (
          <Views key={page} page={page} data={data} open={open} />
        ) : !data.agents.length ? (
          <p className="loading">{t.empty}</p>
        ) : flat ? (
          <section className="list">
            {failed && <p role="status">{t.no3d}</p>}
            <Summary data={data} />
            {data.agents.map((a) => (
              <button className="card row" key={a.id} onClick={() => open(a.id)}>
                <Portrait id={a.id} />
                <span className="grow">
                  <strong>{a.name}</strong> · {a.role ?? t.role}
                  <small>
                    {a.state.kind === 'stale'
                      ? `${t.observed} · ${time(a.observedAt)}`
                      : (a.task ?? describe(a.state))}
                  </small>
                </span>
                <Status state={a.state} />
                <ChevronRight size={16} />
              </button>
            ))}
          </section>
        ) : (
          <Suspense fallback={<div className="loading">{t.loading}</div>}>
            <div className="sr-only">
              <Summary data={data} />
            </div>
            <Office
              data={data}
              selected={selected}
              onSelect={open}
              onClose={close}
              reduced={reduced}
              hour={hour(now)}
              onFail={() => setFailed(true)}
            />
          </Suspense>
        )}
        {selected && <Details key={selected.id} a={selected} agents={data.agents} close={close} />}
      </div>
    </main>
  )
}
document.title = t.title
createRoot(document.getElementById('root')!).render(
  import.meta.env.DEV ? <App /> : <Access>{(session) => <App session={session} />}</Access>,
)
