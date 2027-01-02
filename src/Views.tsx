import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarClock,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  Copy,
  Eye,
  Flag,
  Timer,
  UserRound,
  X,
} from 'lucide-react'
import { zone, type Agent, type OfficeView } from './events'
import { useLanguage } from './i18n'
import { duration } from './clock'
import { Status } from './Status'
import { Portrait } from './Portrait'
import type { Look } from './people'

export const pages = ['office', 'list', 'board', 'timeline', 'jobsTitle', 'usage', 'wiki'] as const
export type Page = (typeof pages)[number]

function TaskDetails({
  task,
  owner,
  appearance,
  close,
  open,
}: {
  task: OfficeView['tasks'][number]
  owner?: Agent
  appearance?: Look
  close: () => void
  open: (id: string) => void
}) {
  const { t, tools, stamp, time } = useLanguage()
  const exit = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(new Set<string>())
  const [copied, setCopied] = useState<string>()
  const [copyError, setCopyError] = useState(false)
  const steps = (task.steps ?? []).map((step, i) => ({
    ...step,
    key: `${step.at}:${step.kind}:${i}`,
  }))
  const all = steps.every((step) => expanded.has(step.key))
  const result =
    task.status === 'done' && !task.stale
      ? steps.find((step) => step.kind === 'completed')?.note
      : undefined
  const assignee = owner?.name ?? (task.assignee ? t.unavailable : t.unassigned)
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
      setCopyError(false)
    } catch {
      setCopied(undefined)
      setCopyError(true)
    }
  }
  useEffect(() => {
    exit.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div role="dialog" className="task-reader card" aria-label={t.taskDetail}>
      <div className="row task-heading">
        {appearance ? <Portrait appearance={appearance} /> : <ClipboardList />}
        <div className="grow">
          <h2>{task.title}</h2>
          <span>
            {assignee}
            {owner?.role && ` · ${owner.role}`}
          </span>
        </div>
        {task.stale ? (
          <Status state={{ kind: 'stale' }} />
        ) : (
          <span className={`status ${task.status}`}>{t.taskStatus[task.status]}</span>
        )}
        <button ref={exit} className="icon" aria-label={t.close} onClick={close}>
          <X />
        </button>
      </div>
      {result && (
        <section className="task-result">
          <div className="line">
            <h3>
              <CheckCheck />
              {t.taskResult}
            </h3>
            <button className="row" onClick={() => void copy(result)} aria-live="polite">
              <Copy size={15} />
              {copied === result ? t.resultCopied : t.copyResult}
            </button>
          </div>
          <p>{result}</p>
          {copyError && <p role="alert">{t.copyFailed}</p>}
        </section>
      )}
      {task.input && !task.stale && <p className="notice">{task.input.request ?? t.noQuestion}</p>}
      <h3>{t.taskAssignment}</h3>
      <p>{task.title}</p>
      <div className="task-facts row">
        <span>
          <UserRound />
          {t.assignedTo}: {assignee}
        </span>
        <span>
          <Flag />
          {t.priority} {task.priority}
        </span>
        <span title={t.elapsedInfo}>
          <Timer />
          {t.elapsed}: {duration(task.elapsedSeconds)}
        </span>
        <span>
          <CalendarClock />
          {t.observed} · {stamp.format(new Date(task.at))}
        </span>
        {task.stale && (
          <span>
            {t.taskStatus[task.status]} · {t.state.stale}
          </span>
        )}
      </div>
      <div className="line">
        <h3>
          {t.taskSteps} <span className="count">{steps.length}</span>
        </h3>
        {!!steps.length && (
          <button
            className="expand-steps"
            onClick={() => setExpanded(new Set(all ? [] : steps.map((step) => step.key)))}
          >
            {all ? t.collapseSteps : t.expandSteps}
          </button>
        )}
      </div>
      {steps.length ? (
        <ol>
          {steps.map((step) => {
            const shown = expanded.has(step.key)
            const Icon =
              step.outcome === 'ok' || step.kind === 'completed'
                ? CircleCheck
                : step.outcome === 'error' || step.kind === 'blocked'
                  ? CircleAlert
                  : ClipboardList
            return (
              <li key={step.key}>
                <button
                  className="row"
                  aria-expanded={shown}
                  onClick={() => {
                    const next = new Set(expanded)
                    if (shown) next.delete(step.key)
                    else next.add(step.key)
                    setExpanded(next)
                  }}
                >
                  <ChevronRight size={16} />
                  <Icon size={17} />
                  <strong className="grow">
                    {t.taskStep[step.kind]}
                    {step.tool && ` · ${tools[step.tool]}`}
                  </strong>
                  <time dateTime={step.at}>{time(step.at)}</time>
                </button>
                <div hidden={!shown}>
                  <small>{stamp.format(new Date(step.at))}</small>
                  {step.command && <code>{step.command}</code>}
                  {step.note && <p>{step.note}</p>}
                  {step.outcome && (
                    <small>
                      {t.outcome[step.outcome]}
                      {step.ms !== undefined && ` · ${step.ms} ms`}
                    </small>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <p>{t.noSteps}</p>
      )}
      <small>{t.hiddenArgs}</small>
      <div className="line task-footer">
        <small className="row">
          <Eye size={16} />
          {t.viewOnly}
        </small>
        {owner && (
          <button className="row to-agent" onClick={() => open(owner.id)}>
            {t.showAgent} · {owner.name}
            <ArrowUpRight size={17} />
          </button>
        )}
      </div>
    </div>
  )
}

type ScheduledJob = Agent['jobs'][number] & { agent: Agent }

function PlanningAction({
  job,
  action,
  ask,
  close,
}: {
  job: ScheduledJob
  action: 'edit' | 'delete'
  ask: (text: string) => boolean
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { t, stamp } = useLanguage()
  const [changes, change] = useState('')
  const [error, fail] = useState(false)
  const title = action === 'edit' ? t.editJob : t.deleteJob
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="settings task-detail"
      aria-label={title}
      onClose={close}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="row">
        <h2 className="grow">{title}</h2>
        <button className="icon" aria-label={t.close} onClick={() => dialog.current?.close()}>
          <X />
        </button>
      </div>
      <strong>{job.name}</strong>
      <p>
        {job.agent.name} · {stamp.format(new Date(job.next))}
      </p>
      <p>{t.jobActionInfo}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!job.id) {
            fail(true)
            return
          }
          const text = [
            action === 'edit' ? t.jobEditPrompt : t.jobDeletePrompt,
            t.jobSummary(job.agent.name, job.name, job.next),
            t.jobReferences(job.agent.id, job.id),
            t.jobReferenceInfo,
            t.jobVerify,
            action === 'edit' ? t.jobEditRequest(changes.trim()) : t.jobDeleteRequest,
          ].join('\n')
          if (!ask(text)) {
            fail(true)
            return
          }
          dialog.current?.close()
        }}
      >
        {action === 'edit' ? (
          <label>
            {t.jobChanges}
            <textarea
              autoFocus
              required
              maxLength={2000}
              value={changes}
              placeholder={t.jobChangeHint}
              onChange={(event) => change(event.target.value)}
            />
          </label>
        ) : (
          <p className="notice">{t.jobDeleteConfirm}</p>
        )}
        {error && <p role="alert">{job.id ? t.jobDraftBusy : t.jobIdRequired}</p>}
        <div className="row">
          <button type="button" onClick={() => dialog.current?.close()}>
            {t.cancel}
          </button>
          <button type="submit" disabled={action === 'edit' && !changes.trim()}>
            {t.reviewInChat}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function Views({
  data,
  page,
  appearance,
  jobTitle,
  open,
  ask,
}: {
  data: OfficeView
  page: Page
  appearance: (id: string) => Look
  jobTitle: (id: string) => string
  open: (id: string) => void
  ask?: (text: string) => boolean
}) {
  const { t, locale, stamp, activityText, describe } = useLanguage()
  const [agentId, agent] = useState(''),
    [role, setRole] = useState(''),
    [kind, filter] = useState(''),
    [query, search] = useState('')
  const roles = Array.from(new Set(data.agents.map((a) => a.role ?? t.role))).sort((a, b) =>
    a.localeCompare(b, locale),
  )
  useEffect(() => {
    if (role && !roles.includes(role)) setRole('')
  }, [role, roles])
  const agents = data.agents.filter(
    (a) => (!agentId || a.id === agentId) && (!role || (a.role ?? t.role) === role),
  )
  const agentIds = new Set(agents.map((a) => a.id))
  const tasks = data.tasks.filter(
    (task) => (!agentId && !role) || (!!task.assignee && agentIds.has(task.assignee)),
  )
  const [jobAction, setJobAction] = useState<{
    job: ScheduledJob
    action: 'edit' | 'delete'
  }>()
  const [taskId, selectTask] = useState<string>()
  const origin = useRef<HTMLButtonElement>(null)
  const agentToOpen = useRef<string>(undefined)
  const selected = data.tasks.find((task) => task.id === taskId)
  const owner = data.agents.find((a) => a.id === selected?.assignee)
  function closeTask() {
    selectTask(undefined)
    search('')
  }
  useEffect(() => {
    if (selected || !origin.current) return
    origin.current.focus()
    origin.current = null
    if (agentToOpen.current) {
      open(agentToOpen.current)
      agentToOpen.current = undefined
    }
  }, [selected, open])
  const matching = selected
    ? tasks.filter((task) =>
        task.title.toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)),
      )
    : []
  const activity =
    page !== 'timeline'
      ? []
      : agents
          .flatMap((a) =>
            a.activity.map((item) => ({
              ...item,
              agent: a,
              detail: activityText(item, data.agents),
            })),
          )
          .filter(
            (e) =>
              (!kind || kind === e.state.kind) &&
              [e.agent.name, jobTitle(e.agent.id), describe(e.state), e.detail, e.model]
                .join(' ')
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
          )
          .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.sequence - a.sequence)
  const jobs = agents
    .flatMap((a) => a.jobs.map((job) => ({ ...job, agent: a })))
    .sort((a, b) => Date.parse(a.next) - Date.parse(b.next))
  return (
    <div
      className={selected ? 'reading-task' : 'view-container'}
      onKeyDown={(e) => {
        if (selected && e.key === 'Escape' && !e.defaultPrevented) closeTask()
      }}
    >
      <section className={page === 'timeline' ? 'views timeline' : 'views'}>
        {selected && (
          <div className="task-picker">
            <h2>
              {t.taskList} <span className="count">{matching.length}</span>
            </h2>
            <input
              type="search"
              aria-label={t.taskSearch}
              placeholder={t.taskSearch}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {matching.map((task) => {
              const agent = data.agents.find((a) => a.id === task.assignee)
              return (
                <button
                  className="row"
                  key={task.id}
                  aria-pressed={task.id === selected.id}
                  onClick={() => selectTask(task.id)}
                >
                  {agent ? <Portrait appearance={appearance(agent.id)} /> : <ClipboardList />}
                  <span className="grow">
                    <strong>{task.title}</strong>
                    <small>
                      {agent?.name ?? (task.assignee ? t.unavailable : t.unassigned)} ·{' '}
                      {task.stale ? t.state.stale : t.taskStatus[task.status]}
                    </small>
                  </span>
                  <ChevronRight size={16} />
                </button>
              )
            })}
            {!matching.length && <p>{t.noMatches}</p>}
          </div>
        )}
        <h2>{t[page]}</h2>
        <div className="filters">
          <select aria-label={t.agents} value={agentId} onChange={(e) => agent(e.target.value)}>
            <option value="">{t.allAgents}</option>
            {data.agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {(page === 'board' || page === 'timeline') && (
            <select
              aria-label={page === 'timeline' ? t.timelineRoles : t.roleGroup}
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="">{page === 'timeline' ? t.timelineRoles : t.allRoles}</option>
              {roles.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
          {page === 'timeline' && (
            <>
              <select
                aria-label={t.allStates}
                value={kind}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">{t.allStates}</option>
                {Object.entries(t.state)
                  .filter(([k]) => k !== 'stale')
                  .map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
              </select>
              <input
                type="search"
                aria-label={t.search}
                placeholder={t.search}
                title={t.activitySearch}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </>
          )}
        </div>
        {page === 'board' ? (
          <div className="columns">
            {(['triage', 'todo', 'ready', 'running', 'blocked', 'review', 'done'] as const).map(
              (status) => {
                const columnTasks = tasks.filter((task) => task.status === status)
                if (!columnTasks.length) return null
                return (
                  <section key={status}>
                    <h3>
                      {t.taskStatus[status]} · {columnTasks.length}
                    </h3>
                    {columnTasks.map((task) => {
                      const owner = agents.find((a) => a.id === task.assignee)
                      return (
                        <button
                          className="card"
                          key={task.id}
                          onClick={(event) => {
                            origin.current = event.currentTarget
                            selectTask(task.id)
                          }}
                        >
                          <strong>{task.title}</strong>
                          {task.input && !task.stale && (
                            <div>{task.input.request ?? t.noQuestion}</div>
                          )}
                          <small>{owner?.name ?? task.assignee ?? t.unassigned}</small>
                          <small title={t.elapsedInfo}>
                            {t.elapsed}: {duration(task.elapsedSeconds)}
                          </small>
                          {task.stale && <Status state={{ kind: 'stale' }} />}
                        </button>
                      )
                    })}
                  </section>
                )
              },
            )}
            {!tasks.length && (agentId || role ? t.noMatches : t.noTasks)}
          </div>
        ) : page === 'timeline' ? (
          <>
            {activity.length > 0 && (
              <div className="activity-log card">
                {activity.map(({ agent: a, state, at, sequence, detail, model }) => (
                  <button
                    key={`${a.id}:${sequence}`}
                    className="activity-row"
                    onClick={() => open(a.id)}
                  >
                    <time dateTime={at}>{stamp.format(new Date(at))}</time>
                    <Portrait appearance={appearance(a.id)} />
                    <span className="activity-agent">
                      <strong>{a.name}</strong>
                      <small>
                        {jobTitle(a.id)}
                        {model && ` · ${model}`}
                      </small>
                    </span>
                    <Status state={state} />
                    <span className="activity-description">{detail}</span>
                  </button>
                ))}
              </div>
            )}
            {!activity.length && t.noMatches}
          </>
        ) : (
          <>
            <p>{ask ? t.jobActionInfo : t.jobChatRequired}</p>
            {jobs.map((job, index) => {
              const { agent: a, name, next, result } = job
              const disabled = !ask || !job.id
              return (
                <article className="card" key={`${a.id}:${job.id ?? index}`}>
                  <div className="line">
                    <button className="job-agent" onClick={() => open(a.id)}>
                      <strong>{name}</strong>
                    </button>
                    <time>
                      {new Date(next).toLocaleString(locale, {
                        timeZone: zone,
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </time>
                  </div>
                  <div className="line">
                    <small>{a.name}</small>
                    <small>
                      {t.result}:{' '}
                      {result === 'ok' ? t.ok : result === 'error' ? t.failed : t.unavailable}
                    </small>
                  </div>
                  {a.state.kind === 'stale' && <Status state={a.state} />}
                  {ask && !job.id && <small>{t.jobIdRequired}</small>}
                  <div className="row job-actions">
                    <button
                      disabled={disabled}
                      onClick={() => setJobAction({ job, action: 'edit' })}
                    >
                      {t.editJob}
                    </button>
                    <button
                      disabled={disabled}
                      onClick={() => setJobAction({ job, action: 'delete' })}
                    >
                      {t.deleteJob}
                    </button>
                  </div>
                </article>
              )
            })}
            {!jobs.length && t.noMatches}
            {jobAction && ask && (
              <PlanningAction {...jobAction} ask={ask} close={() => setJobAction(undefined)} />
            )}
          </>
        )}
      </section>
      {selected && (
        <TaskDetails
          key={selected.id}
          task={selected}
          owner={owner}
          appearance={owner && appearance(owner.id)}
          close={closeTask}
          open={(id) => {
            agentToOpen.current = id
            closeTask()
          }}
        />
      )}
    </div>
  )
}
