import { useEffect, useRef, useState } from 'react'
import { Brain, ClipboardList, Terminal, X } from 'lucide-react'
import { zone, type Agent, type OfficeView } from './events'
import { activityText, describe, t } from './nl'
import { duration, stamp } from './clock'
import { Status } from './Status'
import { Portrait } from './Portrait'
import type { Look } from './people'

export const pages = ['office', 'list', 'board', 'timeline', 'jobsTitle', 'wiki'] as const
export type Page = (typeof pages)[number]

const tools = { ...t.tools, ...t.taskTool }

function TaskDetails({
  task,
  owner,
  close,
  open,
}: {
  task: OfficeView['tasks'][number]
  owner?: Agent
  close: () => void
  open: (id: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="settings task-detail"
      aria-label={t.taskDetail}
      onClose={close}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="row">
        <h2 className="grow">
          <ClipboardList />
          {t.taskDetail}
        </h2>
        <button className="icon" aria-label={t.close} onClick={() => dialog.current?.close()}>
          <X />
        </button>
      </div>
      <h2>{task.title}</h2>
      <p className="row">
        {t.taskStatus[task.status]} · {t.priority} {task.priority}
        {task.stale && <Status state={{ kind: 'stale' }} />}
      </p>
      <p>
        {t.assignedTo}:{' '}
        <strong>{owner?.name ?? (task.assignee ? t.unavailable : t.unassigned)}</strong>
      </p>
      <p title={t.elapsedInfo}>
        {t.elapsed}: <strong>{duration(task.elapsedSeconds)}</strong>
      </p>
      <small>
        {t.observed} · {stamp.format(new Date(task.at))}
      </small>
      {task.input && !task.stale && <p className="notice">{task.input.request ?? t.noQuestion}</p>}
      <h3>{t.taskSteps}</h3>
      {task.steps?.length ? (
        <ol>
          {task.steps.map((step, index) => {
            const Icon =
              step.kind === 'thinking' ? Brain : step.tool === 'terminal' ? Terminal : ClipboardList
            return (
              <li key={`${step.at}:${index}`}>
                <Icon size={16} />
                <div>
                  <time dateTime={step.at}>{stamp.format(new Date(step.at))}</time>
                  <div>
                    <strong>{t.taskStep[step.kind]}</strong>
                    {step.tool && ` · ${tools[step.tool]}`}
                  </div>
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
      {owner && (
        <button
          className="to-agent"
          onClick={() => {
            dialog.current?.close()
            open(owner.id)
          }}
        >
          {t.showAgent} · {owner.name}
        </button>
      )}
    </dialog>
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
          const text = [
            action === 'edit'
              ? 'Pas deze geplande Hermes-taak aan.'
              : 'Verwijder deze geplande Hermes-taak definitief.',
            `Agent: ${job.agent.name}. Naam: ${job.name}. Volgende uitvoering waargenomen: ${job.next}.`,
            `Agentreferentie: ${job.agent.id}. Taakreferentie: ${job.id}.`,
            'Deze referenties zijn de eerste 24 hextekens van SHA-256 van respectievelijk de canonieke profielnaam en de lokale cron job-id.',
            'Controleer de actuele planning en identificeer exact deze taak in dit profiel. Bij een ontbrekende of onduidelijke match: niets wijzigen en om verduidelijking vragen.',
            action === 'edit'
              ? `Gewenste wijziging:\n${changes.trim()}`
              : 'Verwijder alleen deze taak, geen andere taken.',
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
        {error && <p role="alert">{t.jobDraftBusy}</p>}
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
  const [agentId, agent] = useState(''),
    [role, setRole] = useState(''),
    [kind, filter] = useState(''),
    [query, search] = useState('')
  const roles = Array.from(new Set(data.agents.map((a) => a.role ?? t.role))).sort((a, b) =>
    a.localeCompare(b, 'nl'),
  )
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
  const selected = data.tasks.find((task) => task.id === taskId)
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
    <section className={page === 'timeline' ? 'views timeline' : 'views'}>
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
            <select aria-label={t.allStates} value={kind} onChange={(e) => filter(e.target.value)}>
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
                      <button className="card" key={task.id} onClick={() => selectTask(task.id)}>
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
          {selected && (
            <TaskDetails
              task={selected}
              owner={data.agents.find((a) => a.id === selected.assignee)}
              close={() => selectTask(undefined)}
              open={open}
            />
          )}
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
                    {new Date(next).toLocaleString('nl-NL', {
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
                  <button disabled={disabled} onClick={() => setJobAction({ job, action: 'edit' })}>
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
  )
}
