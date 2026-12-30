import { useEffect, useRef, useState } from 'react'
import { Brain, ClipboardList, Terminal, X } from 'lucide-react'
import { zone, type Agent, type OfficeView } from './events'
import { describe, t } from './nl'
import { time } from './clock'
import { Status } from './Status'

export const pages = ['office', 'list', 'board', 'timeline', 'jobsTitle', 'wiki'] as const
export type Page = (typeof pages)[number]

const stamp = new Intl.DateTimeFormat('nl-NL', {
  timeZone: zone,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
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
        {t.assignedTo}: <strong>{owner?.name ?? (task.assignee ? t.unavailable : t.unassigned)}</strong>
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

export function Views({
  data,
  page,
  open,
}: {
  data: OfficeView
  page: Page
  open: (id: string) => void
}) {
  const [agentId, agent] = useState(''),
    [kind, filter] = useState(''),
    [query, search] = useState('')
  const agents = data.agents.filter((a) => !agentId || a.id === agentId)
  const [taskId, selectTask] = useState<string>()
  const selected = data.tasks.find((task) => task.id === taskId)
  const activity = agents
    .flatMap((a) => a.activity.map((item) => ({ ...item, agent: a })))
    .filter(
      (e) =>
        (!kind || kind === e.state.kind) &&
        `${e.agent.name} ${describe(e.state)}`.toLowerCase().includes(query.toLowerCase()),
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const jobs = agents
    .flatMap((a) => a.jobs.map((job) => ({ ...job, agent: a })))
    .sort((a, b) => Date.parse(a.next) - Date.parse(b.next))
  return (
    <section className="views">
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
              const tasks = data.tasks.filter(
                (task) => task.status === status && (!agentId || task.assignee === agentId),
              )
              if (!tasks.length) return null
              return (
                <section key={status}>
                  <h3>
                    {t.taskStatus[status]} · {tasks.length}
                  </h3>
                  {tasks.map((task) => {
                    const owner = agents.find((a) => a.id === task.assignee)
                    return (
                      <button className="card" key={task.id} onClick={() => selectTask(task.id)}>
                        <strong>{task.title}</strong>
                        {task.input && !task.stale && <div>{task.input.request ?? t.noQuestion}</div>}
                        <small>{owner?.name ?? task.assignee ?? t.unassigned}</small>
                        {task.stale && <Status state={{ kind: 'stale' }} />}
                      </button>
                    )
                  })}
                </section>
              )
            },
          )}
          {!data.tasks.some((task) => !agentId || task.assignee === agentId) && t.noTasks}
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
          {activity.map(({ agent: a, state, at }) => (
            <button key={`${a.id}:${at}`} className="card line" onClick={() => open(a.id)}>
              <time>
                {new Date(at).toLocaleDateString('nl-NL', {
                  timeZone: zone,
                  month: 'short',
                  day: 'numeric',
                })}{' '}
                · {time(at)}
              </time>
              <strong className="grow">{a.name}</strong>
              <Status state={state} />
            </button>
          ))}
          {!activity.length && t.noMatches}
        </>
      ) : (
        <>
          {jobs.map(({ agent: a, name, next, result }) => (
            <button className="card" key={`${a.id}:${name}`} onClick={() => open(a.id)}>
              <div className="line">
                <strong>{name}</strong>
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
                  {t.result}: {result === 'ok' ? t.ok : result === 'error' ? t.failed : t.unavailable}
                </small>
              </div>
              {a.state.kind === 'stale' && <Status state={a.state} />}
            </button>
          ))}
          {!jobs.length && t.noMatches}
        </>
      )}
    </section>
  )
}
