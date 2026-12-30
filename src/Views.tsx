import { useState } from 'react'
import { zone, type OfficeView } from './events'
import { describe, t, time } from './nl'
import { Status } from './Status'

export const pages = ['office', 'list', 'board', 'timeline', 'jobsTitle'] as const
export type Page = (typeof pages)[number]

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
                      <button
                        className="card"
                        key={task.id}
                        disabled={!owner}
                        onClick={() => owner && open(owner.id)}
                      >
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
