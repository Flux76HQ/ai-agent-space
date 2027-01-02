import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  mdiAccountGroupOutline,
  mdiBookOpenPageVariantOutline,
  mdiCalendarClockOutline,
  mdiChartBar,
  mdiCogOutline,
  mdiOfficeBuildingOutline,
  mdiPulse,
  mdiViewColumnOutline,
} from '@mdi/js'
import { Mdi } from './Mdi'
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarClock,
  Check,
  ChevronRight,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Clock3,
  Hand,
  History,
  MessageCircleQuestion,
  Moon,
  Radio,
  Sun,
  Unplug,
  X,
} from 'lucide-react'
import type { Agent, OfficeView } from './events'
import { Access, Account, hasUpdate, UpdateNotice, type Session } from './Account'
import { useOfficeCamera } from './office/camera'
import { Chat, type ChatHandle } from './Chat'
import { InstallOffer, ios, useBadge } from './Pwa'
import { useFeed } from './feed'
import { Views, pages, type Page } from './Views'
import { OfficeMeter, Usage, useOfficeMeter } from './Usage'
import { Status } from './Status'
import { SessionHistory } from './SessionHistory'
import { LanguageProvider, LanguagePicker, useLanguage } from './i18n'
import type { Messages } from './nl'
import { duration, hour } from './clock'
import { Portrait } from './Portrait'
import {
  assignment,
  emptyWardrobe,
  isOutfit,
  look,
  planOffice,
  roleStyle,
  type Look,
  type Table,
  type Wardrobe,
} from './people'
import { request } from './request'
import { WardrobeEditor } from './WardrobeEditor'
import { scenarios, type Scenario } from './simulator'
import './style.css'
import './studio-settings.css'

const Office = lazy(() => import('./office/Office'))
const Wiki = lazy(() => import('./Wiki'))
const menu = {
  office: mdiOfficeBuildingOutline,
  list: mdiAccountGroupOutline,
  board: mdiViewColumnOutline,
  timeline: mdiPulse,
  jobsTitle: mdiCalendarClockOutline,
  usage: mdiChartBar,
  wiki: mdiBookOpenPageVariantOutline,
}
const activeStates = new Set(['working', 'thinking', 'tool', 'meeting', 'handoff'])

// Keep browser pinch zoom out of the office UI, including top-layer dialogs.
function preventPagePinch(event: Event) {
  if (!event.cancelable || event.defaultPrevented) return
  if (event instanceof WheelEvent && !event.ctrlKey) return
  if (event.type === 'touchmove' && event instanceof TouchEvent && event.touches.length < 2) return
  if (
    (event.target instanceof Element && event.target.closest('main')) ||
    matchMedia('(max-width: 720px)').matches
  )
    event.preventDefault()
}
for (const name of ['gesturestart', 'gesturechange', 'touchmove', 'wheel'])
  document.addEventListener(name, preventPagePinch, { passive: false })

function TeamToggle({
  data,
  expanded,
  toggle,
  showAll,
}: {
  data: OfficeView
  expanded: boolean
  toggle: () => void
  showAll?: () => void
}) {
  const { t } = useLanguage()
  const active = data.agents.filter((a) => activeStates.has(a.state.kind)).length
  const waiting = data.agents.filter((a) => a.state.kind === 'waiting').length
  const errors = data.agents.filter((a) => a.state.kind === 'error').length
  return (
    <h2 className="team-heading">
      <button
        className="row"
        aria-expanded={expanded}
        aria-controls="team-members"
        onClick={toggle}
      >
        <Mdi path={mdiAccountGroupOutline} />
        <span>{showAll && expanded ? t.myTeam : t.team}</span>
        {!expanded && (
          <small>
            {data.connection === 'ok' ? t.teamCounts(active, waiting, errors) : t.unavailable}
          </small>
        )}
        <span className="count">{data.agents.length}</span>
        {expanded ? <ChevronDown /> : <ChevronRight />}
      </button>
      {showAll && expanded && (
        <button className="row all-agents" onClick={showAll}>
          {t.allAgents}
          <ArrowRight size={16} />
        </button>
      )}
    </h2>
  )
}

function Summary({ data }: { data: OfficeView }) {
  const { t } = useLanguage()
  const s = data.totals
  return (
    <div className="summary" aria-label={t.today}>
      {[CircleCheck, Activity, CircleAlert, Hand].map((Icon, i) => (
        <div key={t.totals[i]}>
          <Icon size={18} />
          <b>{[s?.done, s?.running, s?.failed, s?.waiting][i] ?? '—'}</b>
          {t.totals[i]}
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
  const { t, time } = useLanguage()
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

function sessionInfo(a: Agent, t: Messages) {
  const active = a.activeSessionId
  const session = active ? a.sessions.find((s) => s.id === active) : a.sessions[0]
  const latest = !active || active === a.sessions[0]?.id
  return {
    title: session?.title ?? (active ? t.sessionRef(active) : t.unavailable),
    at: session?.at ?? (latest ? a.usageSince : undefined),
    model: session?.model ?? (latest ? a.model : undefined),
    tokens: session?.tokens ?? (latest ? a.tokens : undefined),
  }
}

function Details({
  a,
  data,
  close,
  appearance,
  table,
}: {
  a: Agent
  data: OfficeView
  close: () => void
  appearance: Look
  table?: Table
}) {
  const { t } = useLanguage()
  const exit = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    exit.current?.focus()
  }, [a.id])
  return (
    <aside className="details card" aria-label={a.name}>
      <div className="row">
        <Portrait appearance={appearance} />
        <div className="grow">
          <h2>{a.name}</h2>
          {t.roleAtTable(a.role ?? t.role, table, table?.manager === a.id)}
        </div>
        <button className="icon" aria-label={t.close} onClick={close} ref={exit}>
          <X />
        </button>
      </div>
      <AgentInfo a={a} data={data} table={table} />
    </aside>
  )
}

function AgentInfo({ a, data, table }: { a: Agent; data: OfficeView; table?: Table }) {
  const { t, time, stamp, locale, activityText } = useLanguage()
  const { state } = a
  const session = sessionInfo(a, t)
  const target = state.kind === 'handoff' && data.agents.find((other) => other.id === state.target)
  const requests = data.needs.filter(({ agent, title }) => agent.id === a.id && title)
  const tasks = data.tasks
    .filter((task) => task.assignee === a.id)
    .sort((a, b) => (b.steps?.[0]?.at ?? '').localeCompare(a.steps?.[0]?.at ?? ''))
  return (
    <div className="agent-info">
      <section>
        {table && (
          <div className="row assigned-table">
            {table.logo && <img src={table.logo} alt="" />}
            <strong>{table.name}</strong>
            {table.manager && (
              <span>
                {t.pjm} ·{' '}
                {data.agents.find((agent) => agent.id === table.manager)?.name ?? t.missingMember}
              </span>
            )}
          </div>
        )}
        <h3>{t.task}</h3>
        <strong>{a.task ?? (state.kind === 'idle' ? t.none : t.unavailable)}</strong>
        <div className="row">
          <Status state={state} />
          {target && t.handoff(target.name)}
          {state.kind === 'tool' && state.command && <code>{state.command}</code>}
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
          {t.observed} · {stamp.format(new Date(a.observedAt))}
        </small>
      </section>
      <section>
        <h3>
          <History />
          {a.activeSessionId ? t.activeSession : t.latestSession}
        </h3>
        <strong>{session.title}</strong>
        {a.activeSessionId && session.at && <small>{t.sessionRef(a.activeSessionId)}</small>}
        {session.at && (
          <small>
            {t.usageSince} {stamp.format(new Date(session.at))}
          </small>
        )}
        {!a.activeSessionId && <small>{t.noActiveSession}</small>}
        <div className="metadata">
          <div>
            {t.model}
            <strong>{session.model ?? t.unavailable}</strong>
          </div>
          <div>
            {t.tokens}
            <strong>{session.tokens?.toLocaleString(locale) ?? '—'}</strong>
          </div>
        </div>
      </section>
      {requests.length > 0 && (
        <section>
          <h3>
            <Hand />
            {t.openRequests}
          </h3>
          {requests.map(({ key, title, request }) => (
            <div key={key} className="notice">
              <strong>{request ?? t.noQuestion}</strong>
              <small>{title}</small>
            </div>
          ))}
        </section>
      )}
      <section>
        <h3>
          <Radio />
          {t.activity}
        </h3>
        {a.activity.map((e) => (
          <div key={e.sequence} className="activity-item">
            <div className="line">
              <Status state={e.state} />
              <time dateTime={e.at}>{stamp.format(new Date(e.at))}</time>
            </div>
            <small>{activityText(e, data.agents)}</small>
          </div>
        ))}
      </section>
      {tasks.length > 0 && (
        <section className="agent-tasks">
          <h3>
            <Check />
            {t.assignedTasks} · {tasks.length}
          </h3>
          {tasks.map((task) => (
            <div className="activity-item" key={task.id}>
              <div>{task.title}</div>
              <small>
                {t.taskStatus[task.status]}
                {task.stale && ` · ${t.state.stale}`}
                {task.elapsedSeconds !== undefined &&
                  ` · ${t.elapsed}: ${duration(task.elapsedSeconds)}`}
              </small>
              {task.steps?.[0] && (
                <small>
                  {stamp.format(new Date(task.steps[0].at))} · {t.taskStep[task.steps[0].kind]}
                  {task.steps[0].command && ` · ${task.steps[0].command}`}
                  {task.steps[0].note && ` · ${task.steps[0].note}`}
                </small>
              )}
            </div>
          ))}
        </section>
      )}
      <SessionHistory key={a.id} agent={a} live={data.mode === 'live'} />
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
        {a.jobs.map((job, index) => (
          <div key={job.id ?? index}>
            <div className="line">
              {job.name}
              <time>
                {t.next} · {stamp.format(new Date(job.next))}
              </time>
            </div>
            <small>
              {t.result}:{' '}
              {job.result === 'ok' ? t.ok : job.result === 'error' ? t.failed : t.unavailable}
            </small>
          </div>
        ))}
      </section>
    </div>
  )
}

function AgentCard({
  a,
  data,
  appearance,
  table,
  expanded,
  toggle,
}: {
  a: Agent
  data: OfficeView
  appearance: Look
  table?: Table
  expanded: boolean
  toggle: () => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (expanded) {
      button.current?.focus({ preventScroll: true })
      button.current?.closest('article')?.scrollIntoView({ block: 'nearest' })
    }
  }, [expanded])
  const { t, stamp, locale } = useLanguage()
  const session = sessionInfo(a, t)
  const previous = a.activity.find((item) => item.task)
  const task = a.task ?? (previous ? `${t.previousWork}: ${previous.task}` : undefined)
  const panelId = useId()
  return (
    <article className="card agent-card">
      <button
        ref={button}
        className="agent-summary"
        onClick={toggle}
        aria-expanded={expanded}
        aria-controls={panelId}
      >
        <Portrait appearance={appearance} />
        <span className="identity">
          <strong>{a.name}</strong>
          <small>{t.roleAtTable(a.role ?? t.role, table, table?.manager === a.id)}</small>
        </span>
        <Status state={a.state} />
        <span className="agent-work">
          {task && <strong>{task}</strong>}
          <small>
            {a.activeSessionId ? t.activeSession : t.latestSession} ·{' '}
            {session.title === task && a.activeSessionId
              ? `#${a.activeSessionId.slice(0, 8)}`
              : session.title}
          </small>
        </span>
        <span className="agent-usage">
          <small>
            {t.model}: {session.model ?? t.unavailable} · {t.tokens}:{' '}
            {session.tokens?.toLocaleString(locale) ?? '—'}
          </small>
          {session.at && (
            <small>
              {t.usageSince} {stamp.format(new Date(session.at))}
            </small>
          )}
          {a.state.kind === 'stale' && (
            <small>
              {t.observed} · {stamp.format(new Date(a.observedAt))}
            </small>
          )}
        </span>
        {expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
      </button>
      <div hidden={!expanded} id={panelId}>
        {expanded && <AgentInfo a={a} data={data} table={table} />}
      </div>
    </article>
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
  const { t, time, locale } = useLanguage()
  const [scenario, setScenario] = useState<Scenario>('live')
  const demo = session ? !!session.demo : import.meta.env.DEV
  const { data: feed, now, disconnected, chat } = useFeed(demo, scenario)
  const [section, setSection] = useState<'account' | 'appearance' | 'seating'>('account')
  const [config, setConfig] = useState<{ revision: number; data: Wardrobe }>()
  const [unavailable, setUnavailable] = useState(false)
  async function loadWardrobe() {
    if (!session) return
    try {
      const next = await request<{ revision: number; data: Wardrobe }>('/api/v1/wardrobe')
      setConfig((old) => (old && old.revision >= next.revision ? old : next))
      setUnavailable(false)
    } catch {
      setUnavailable(true)
    }
  }
  useEffect(() => {
    void loadWardrobe()
    window.addEventListener('focus', loadWardrobe)
    return () => window.removeEventListener('focus', loadWardrobe)
  }, [])
  const wardrobe = config?.revision ? config.data : emptyWardrobe
  const roster = JSON.stringify(feed.agents.map(({ id, name, role }) => [id, name, role]))
  const team = useMemo(() => {
    const { ids, tables } = planOffice(feed.agents, wardrobe, t.teamTables)
    const people = new Map(
      feed.agents.map((person) => {
        const { role, grade, style, displayRole } = assignment(wardrobe, person)
        const label = displayRole ?? (isOutfit(role) ? t.roleNames[role] : role.slice(7))
        const table = tables.find((table) => table.members.includes(person.id))
        const jobTitle = t.roleAtTable(label, table, table?.manager === person.id)
        return [
          person.id,
          { label, jobTitle, table, appearance: look(person.id, style, grade) },
        ] as const
      }),
    )
    return { ids, tables, people, desks: ids.map((id) => people.get(id)!.appearance) }
  }, [roster, wardrobe, t])
  const data = {
    ...feed,
    agents: feed.agents.map((a) => ({ ...a, role: team.people.get(a.id)!.label })),
  }
  const byId = new Map(data.agents.map((a) => [a.id, a]))
  useBadge(demo ? 0 : data.needs.length, chat.unread)
  const settings = useRef<HTMLDialogElement>(null)
  const [focus, select] = useState<string>()
  const lastFocus = useRef<HTMLElement | null>(null)
  const chatRef = useRef<ChatHandle>(null)
  const prepare = useCallback((text: string) => chatRef.current?.prepare(text) ?? false, [])
  const [hash, setHash] = useState(location.hash)
  const [dashboard, go] = useState<Page>('office')
  const overview = useOfficeCamera()
  const officeHeading = useRef<HTMLDivElement>(null)
  const meter = useOfficeMeter()
  const page = hash.startsWith('#wiki/') ? 'wiki' : dashboard
  useEffect(() => {
    function route() {
      setHash(location.hash)
      select(undefined)
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  const roomy = useMedia('(min-width: 1024px) and (min-height: 680px)')
  const [rosterChoice, setRosterOpen] = useState<boolean>()
  const [requestChoice, setRequestsOpen] = useState<boolean>()
  const [listOpen, setListOpen] = useState(true)
  const [groupRoles, setGroupRoles] = useState(false)
  const [openRoles, setOpenRoles] = useState(new Set<string>())
  const [failed, setFailed] = useState(false)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const selected = data.agents.find((a) => a.id === focus)
  const attention = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    function reveal() {
      if (location.hash !== '#requests') return
      window.history.replaceState(null, '', location.pathname + location.search)
      select(undefined)
      setRequestsOpen(true)
      settings.current?.close()
      document.querySelector<HTMLDialogElement>('dialog.chat[open]')?.close()
      requestAnimationFrame(() => {
        attention.current?.focus()
        attention.current?.closest('.attention')?.scrollTo(0, 0)
      })
    }
    reveal()
    window.addEventListener('hashchange', reveal)
    return () => window.removeEventListener('hashchange', reveal)
  }, [])
  const flat = page !== 'office' || failed
  const current = page === 'office' && failed ? 'list' : page
  const rosterOpen = rosterChoice ?? (roomy && current === 'office')
  const requestsOpen = requestChoice ?? (roomy && (current === 'office' || current === 'board'))
  function navigate(next: Page) {
    select(undefined)
    if (next === 'wiki') {
      location.hash = 'wiki/home.md'
      return
    }
    if (page === 'wiki') location.hash = ''
    go(next)
  }
  function open(id: string) {
    if (current === 'list') {
      setListOpen(true)
      if (groupRoles) {
        const role = byId.get(id)?.role ?? t.role
        setOpenRoles((roles) => new Set(roles).add(role))
      }
    }
    if (document.activeElement instanceof HTMLElement) lastFocus.current = document.activeElement
    select(id)
  }
  function toggleRole(role: string) {
    const next = new Set(openRoles)
    if (next.has(role)) {
      next.delete(role)
      if (selected?.role === role) select(undefined)
    } else next.add(role)
    setOpenRoles(next)
  }
  function close() {
    select(undefined)
    lastFocus.current?.focus()
  }
  const DayIcon = hour(now) >= 7 && hour(now) < 19 ? Sun : Moon
  const listGroups = groupRoles
    ? Array.from(new Set(data.agents.map((a) => a.role ?? t.role)))
        .sort((a, b) => a.localeCompare(b, locale))
        .map((role) => ({
          role,
          agents: data.agents.filter((a) => (a.role ?? t.role) === role),
        }))
    : [{ role: '', agents: data.agents }]
  return (
    <main
      className={flat ? 'flat' : ''}
      data-platform={ios ? 'ios' : 'material'}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && selected && !settings.current?.open) close()
      }}
    >
      <header>
        <div className="brand">
          <img className="logo" alt="" src="/icon.svg" />
          <h1>{t.title}</h1>
          {demo && <span className="demo">{t.demo}</span>}
          {session?.beta && <span className="demo">{t.beta}</span>}
        </div>
        <nav className="toggle" aria-label={t.navigation}>
          {pages.map((p) => (
            <button
              key={p}
              aria-label={t[p]}
              aria-pressed={current === p}
              disabled={p === 'office' && failed}
              onClick={() => navigate(p)}
            >
              <Mdi path={menu[p]} />
              <span>{t[p]}</span>
            </button>
          ))}
        </nav>
        <div className="actions row">
          <div className="clock">
            <DayIcon size={20} />
            <span>{t.city}</span>
            <b>{time(now)}</b>
          </div>
          {session?.chat && !demo && <Chat ref={chatRef} {...chat} wikiLinks={session.wiki} />}
          {!session && <LanguagePicker />}
          {session && (
            <button
              className="icon"
              aria-label={t.account}
              onClick={() => {
                setSection('account')
                void loadWardrobe()
                settings.current?.showModal()
              }}
            >
              <Mdi path={mdiCogOutline} />
            </button>
          )}
        </div>
      </header>
      {session && (hasUpdate(session) ? <UpdateNotice /> : <InstallOffer banner />)}
      {session && (
        <dialog
          className={`settings ${section !== 'account' ? 'studio-settings' : ''}`}
          ref={settings}
          onClose={() => setSection('account')}
        >
          {section === 'account' ? (
            <Account
              session={session}
              close={() => settings.current?.close()}
              customize={setSection}
            />
          ) : config && !unavailable ? (
            <WardrobeEditor
              key={section}
              section={section}
              agents={feed.agents}
              initial={config}
              back={() => setSection('account')}
              close={() => settings.current?.close()}
              update={setConfig}
            />
          ) : (
            <div className="account">
              <p role="alert">{unavailable ? t.loadFailed : t.loading}</p>
              <button onClick={() => setSection('account')}>{t.back}</button>
            </div>
          )}
        </dialog>
      )}
      {disconnected && (
        <p className="notice" role="alert">
          {t.transport}
        </p>
      )}
      <div className="workspace">
        <aside className="rail" style={page === 'wiki' ? { display: 'none' } : undefined}>
          <section className="attention card">
            <h2>
              <button
                className="row"
                ref={attention}
                aria-expanded={requestsOpen}
                aria-controls="active-requests"
                onClick={() => setRequestsOpen(!requestsOpen)}
              >
                <Bell />
                {t.needs}
                <span className="count" aria-live="polite">
                  {data.connection === 'ok' ? data.needs.length : '—'}
                </span>
                {requestsOpen ? <ChevronDown /> : <ChevronRight />}
              </button>
            </h2>
            {data.connection !== 'ok' && (
              <p role="alert">
                <Unplug />
                {t.connection[data.connection]}
              </p>
            )}
            <div id="active-requests" hidden={!requestsOpen}>
              {data.connection === 'ok' &&
                (data.needs.length ? (
                  data.needs.map(({ key, agent: a, since, request, title }) => (
                    <button key={key} className="request" onClick={() => open(a.id)}>
                      <Portrait appearance={team.people.get(a.id)!.appearance} />
                      <div className="grow">
                        <div className="row">
                          <strong>{a.name}</strong>
                          <small>
                            {t.ago(Math.max(0, Math.floor((now - Date.parse(since)) / 60000)))}
                          </small>
                        </div>
                        <div>{request ?? t.noQuestion}</div>
                        {title && <small>{title}</small>}
                      </div>
                      <ChevronRight size={17} />
                    </button>
                  ))
                ) : (
                  <p>
                    <Check />
                    {t.clear}
                  </p>
                ))}
              <NoticeList title={t.questions} items={data.questions} open={open} />
              <NoticeList title={t.unconfirmed} items={data.unconfirmed} open={open} />
            </div>
          </section>
          {current !== 'list' && (
            <section className="roster card">
              <TeamToggle
                data={data}
                expanded={rosterOpen}
                toggle={() => setRosterOpen(!rosterOpen)}
                showAll={() => {
                  setListOpen(true)
                  navigate('list')
                }}
              />
              <div className="members" id="team-members" hidden={!rosterOpen}>
                {data.agents.map((a) => (
                  <button key={a.id} aria-pressed={a.id === focus} onClick={() => open(a.id)}>
                    <Portrait appearance={team.people.get(a.id)!.appearance} />
                    <span className="grow">
                      <strong title={team.people.get(a.id)!.jobTitle}>{a.name}</strong>
                      {team.people.get(a.id)!.table && (
                        <small>{team.people.get(a.id)!.jobTitle}</small>
                      )}
                      <small>
                        {a.state.kind === 'stale'
                          ? `${t.observed} · ${time(a.observedAt)}`
                          : (a.task ?? (team.people.get(a.id)!.table ? undefined : a.role))}
                      </small>
                    </span>
                    <Status state={a.state} />
                  </button>
                ))}
              </div>
            </section>
          )}
          {current === 'office' && (
            <OfficeMeter data={data} now={now} meter={meter} open={() => navigate('usage')} />
          )}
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
        {page === 'wiki' ? (
          <Suspense fallback={<p role="status">{t.wikiLoading}</p>}>
            <Wiki
              hash={hash}
              ask={
                session?.chat && !demo && session.wiki
                  ? { prepare, repository: session.wiki.repository }
                  : undefined
              }
            />
          </Suspense>
        ) : page === 'usage' ? (
          <Usage
            data={data}
            now={now}
            projects={session && (!config || unavailable) ? undefined : (wardrobe.projects ?? [])}
            open={open}
          />
        ) : page !== 'office' && page !== 'list' ? (
          <Views
            key={page}
            page={page}
            data={data}
            appearance={(id) => team.people.get(id)!.appearance}
            jobTitle={(id) => team.people.get(id)!.jobTitle}
            open={open}
            ask={session?.chat && !demo ? prepare : undefined}
          />
        ) : !data.agents.length ? (
          <p className="loading">{t.empty}</p>
        ) : flat ? (
          <section className="list">
            {failed && <p role="status">{t.no3d}</p>}
            <Summary data={data} />
            <div className="list-toolbar">
              <TeamToggle
                data={data}
                expanded={listOpen}
                toggle={() => {
                  select(undefined)
                  setListOpen(!listOpen)
                }}
              />
              <button
                className="role-switch"
                role="switch"
                aria-checked={groupRoles}
                onClick={() => {
                  select(undefined)
                  setOpenRoles(new Set())
                  setGroupRoles(!groupRoles)
                }}
              >
                {t.groupBy}
                <span aria-hidden="true" />
              </button>
            </div>
            <div id="team-members" hidden={!listOpen}>
              {listGroups.map(({ role, agents }, index) => {
                const expanded = !role || openRoles.has(role)
                const groupId = `role-members-${index}`
                return (
                  <section key={role} aria-label={role || t.team}>
                    {role && (
                      <h3>
                        <button
                          className="role-toggle row"
                          aria-expanded={expanded}
                          aria-controls={groupId}
                          onClick={() => toggleRole(role)}
                        >
                          {expanded ? <ChevronDown /> : <ChevronRight />}
                          {role}
                          <span className="count">{agents.length}</span>
                        </button>
                      </h3>
                    )}
                    <div id={groupId} hidden={!expanded}>
                      {expanded &&
                        agents.map((a) => (
                          <AgentCard
                            a={a}
                            data={data}
                            key={a.id}
                            appearance={team.people.get(a.id)!.appearance}
                            table={team.people.get(a.id)!.table}
                            expanded={selected?.id === a.id}
                            toggle={() => (selected?.id === a.id ? select(undefined) : open(a.id))}
                          />
                        ))}
                    </div>
                  </section>
                )
              })}
            </div>
          </section>
        ) : (
          <Suspense fallback={<div className="loading">{t.loading}</div>}>
            <div className="office-heading" ref={officeHeading}>
              <h2>
                {t.office}
                <span>
                  <Mdi path={mdiAccountGroupOutline} size={16} />
                  {t.agentCount(data.agents.length)}
                </span>
              </h2>
              <strong>{t.today}</strong>
              <Summary data={data} />
            </div>
            <Office
              heading={officeHeading}
              overview={overview}
              meterEnabled={meter.enabled}
              toggleMeter={meter.toggle}
              data={{
                ...data,
                agents: team.ids.map((id) => ({
                  ...byId.get(id)!,
                  role: team.people.get(id)!.jobTitle,
                })),
              }}
              desks={team.desks}
              tables={team.tables}
              visitor={roleStyle(wardrobe, 'visitor')}
              selected={selected}
              onSelect={open}
              onClose={close}
              reduced={reduced}
              hour={hour(now)}
              onFail={() => setFailed(true)}
            />
          </Suspense>
        )}
        {selected && current !== 'list' && (
          <Details
            key={selected.id}
            a={selected}
            appearance={team.people.get(selected.id)!.appearance}
            table={team.people.get(selected.id)!.table}
            data={data}
            close={close}
          />
        )}
      </div>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    {import.meta.env.DEV ? <App /> : <Access>{(session) => <App session={session} />}</Access>}
  </LanguageProvider>,
)
