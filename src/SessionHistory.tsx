import { useEffect, useId, useState } from 'react'
import { ChevronDown, ChevronRight, History } from 'lucide-react'
import { sessionStepLimit, type Agent, type SessionStep } from './events'
import { useLanguage } from './i18n'
import { request } from './request'

function SessionLog({ agent, id, live }: { agent: Agent; id: string; live: boolean }) {
  const { t, stamp, tools, describe, localizeCaption } = useLanguage()
  const [saved, setSaved] = useState<SessionStep[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!live) return
    let active = true
    const query = new URLSearchParams({ agent: agent.id, session: id })
    void request<SessionStep[]>(`/api/v1/session-steps?${query}`)
      .then((result) => {
        if (active) setSaved(result)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [agent.id, id, live])

  // Live events can arrive while the older history is being read.
  const entries = new Map(saved?.map((step) => [step.sequence, step]))
  for (const step of agent.sessionSteps) {
    if (step.sessionId === id) entries.set(step.sequence, step)
  }
  const steps = [...entries.values()]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.sequence - a.sequence)
    .slice(0, sessionStepLimit)
  const previous = agent.activity.filter((item) => item.sessionId === id)
  const loading = live && !saved && !failed
  return (
    <div className="session-log">
      {loading && <small role="status">{t.sessionLoading}</small>}
      {failed && <small role="alert">{t.sessionFailed}</small>}
      {!steps.length && !loading && (
        <small>{previous.length ? t.sessionLegacy : t.sessionEmpty}</small>
      )}
      <ol aria-label={t.sessionHistory} tabIndex={0}>
        {steps.map((step) => (
          <li key={step.sequence}>
            <time dateTime={step.at}>{stamp.format(new Date(step.at))}</time>
            <strong>
              {t.sessionEvents[step.kind]}
              {step.tool && ` · ${tools[step.tool]}`}
            </strong>
            {(step.task || step.code || step.command) && (
              <span>
                {step.task && localizeCaption('task', step.task)}
                {step.task && step.command && ' · '}
                {step.command && <code>{step.command}</code>}
                {step.code && (step.task || step.command) && ' · '}
                {step.code && localizeCaption('reason', `@space:${step.code}`)}
              </span>
            )}
            {(step.outcome || step.ms !== undefined) && (
              <span className={step.outcome === 'error' ? 'step-result error' : 'step-result'}>
                {[step.outcome && t.outcome[step.outcome], step.ms !== undefined && `${step.ms} ms`]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </li>
        ))}
        {!steps.length &&
          !loading &&
          previous.map((item) => (
            <li key={item.sequence}>
              <time dateTime={item.at}>{stamp.format(new Date(item.at))}</time>
              <strong>{describe(item.state)}</strong>
              {item.task && <span>{item.task}</span>}
              {item.state.kind === 'tool' && item.state.command && (
                <code>{item.state.command}</code>
              )}
              {item.state.kind === 'waiting' && <span>{item.state.request}</span>}
            </li>
          ))}
      </ol>
      <small>{t.sessionInfo}</small>
    </div>
  )
}

export function SessionHistory({ agent, live }: { agent: Agent; live: boolean }) {
  const { t, locale, stamp } = useLanguage()
  const [selected, select] = useState<string>()
  const prefix = useId()
  const ids = new Set([
    ...(agent.activeSessionId ? [agent.activeSessionId] : []),
    ...agent.sessions.map((s) => s.id),
    ...agent.sessionSteps.map((s) => s.sessionId),
    ...agent.activity.flatMap((item) => (item.sessionId ? [item.sessionId] : [])),
  ])
  return (
    <section className="session-history">
      <h3>
        <History />
        {t.sessions}
        <small>{t.viewOnly}</small>
      </h3>
      {!ids.size && t.none}
      {[...ids].slice(0, 9).map((id, index) => {
        const session = agent.sessions.find((s) => s.id === id)
        const expanded = selected === id
        const panelId = `${prefix}-${index}`
        return (
          <div key={id}>
            <button
              className="session-toggle"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() => select(expanded ? undefined : id)}
            >
              {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              <span>
                {session?.title ?? t.sessionRef(id)}
                {id === agent.activeSessionId && <small>{t.activeSession}</small>}
              </span>
              {session && <time dateTime={session.at}>{stamp.format(new Date(session.at))}</time>}
            </button>
            <div id={panelId} hidden={!expanded}>
              {expanded && (
                <>
                  <small>
                    <strong>{t.sessionHistory}</strong> · {t.sessionRef(id)}
                    {session?.model && ` · ${session.model}`}
                    {session?.tokens !== undefined &&
                      ` · ${t.tokens}: ${session.tokens.toLocaleString(locale)}`}
                  </small>
                  <SessionLog agent={agent} id={id} live={live} />
                </>
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}
