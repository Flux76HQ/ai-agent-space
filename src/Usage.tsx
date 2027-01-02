import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { z } from 'zod'
import type { OfficeView, UsageCounts } from './events'
import type { Project } from './people'
import { useLanguage } from './i18n'
import { accountWindows, periods, total, usageSummary, type Period } from './usageSummary'
import './usage.css'

const meterKey = 'space-office-quota'
const meterPreference = z.object({ enabled: z.boolean(), period: z.enum(['session', 'week']) })
type MeterPreference = z.infer<typeof meterPreference>

export function useOfficeMeter() {
  const { t } = useLanguage()
  const [preference, setPreference] = useState<MeterPreference>(() => {
    try {
      const stored = localStorage.getItem(meterKey)
      if (stored) return meterPreference.parse(JSON.parse(stored))
    } catch {
      console.warn(t.consumption.storage)
    }
    return { enabled: true, period: 'session' }
  })
  function change(next: MeterPreference) {
    setPreference(next)
    try {
      localStorage.setItem(meterKey, JSON.stringify(next))
    } catch {
      console.warn(t.consumption.storage)
    }
  }
  return {
    ...preference,
    toggle: () => change({ ...preference, enabled: !preference.enabled }),
    choose: (period: MeterPreference['period']) => change({ ...preference, period }),
  }
}

export function OfficeMeter({
  data,
  now,
  meter,
  open,
}: {
  data: OfficeView
  now: number
  meter: ReturnType<typeof useOfficeMeter>
  open: () => void
}) {
  const { t, locale, stamp } = useLanguage()
  const u = t.consumption
  if (!meter.enabled) return null
  const reports = (['claude', 'gpt'] as const).map((key) => ({
    name: key === 'claude' ? 'Claude' : 'GPT',
    report: accountWindows(data.usage?.limits[key], now),
  }))
  const { period } = meter
  return (
    <section className="office-meter card" aria-label={u.allowances}>
      <h2>{u.subscriptions}</h2>
      <div className="meter-period" role="group" aria-label={u.limitPeriod}>
        {(['session', 'week'] as const).map((key) => (
          <button key={key} aria-pressed={period === key} onClick={() => meter.choose(key)}>
            {key === 'session' ? u.shortWindow : u.windows.week}
          </button>
        ))}
      </div>
      {reports.map(({ name, report }) => {
        const reading = report?.rows.find((row) => row.key === period)
        const caption = reading ? `${reading.used.toLocaleString(locale)}%` : '—'
        const stale = data.usageStale || report?.stale
        const note = reading?.resetsAt
          ? `${u.resets} · ${stamp.format(new Date(reading.resetsAt))}`
          : undefined
        return (
          <button
            key={name}
            className="meter-link"
            onClick={open}
            aria-label={[
              t.usage,
              name,
              u.windows[period],
              reading ? caption : t.unavailable,
              stale ? t.state.stale : undefined,
              note,
            ]
              .filter(Boolean)
              .join(' · ')}
            title={note ?? (reading ? t.usage : t.unavailable)}
          >
            <span>
              {name} <b>{caption}</b>
            </span>
            <span className="meter-track" aria-hidden="true">
              {reading && <span style={{ width: `${reading.used}%` }} />}
            </span>
            {stale && <small>{t.state.stale}</small>}
          </button>
        )
      })}
    </section>
  )
}

export function Usage({
  data,
  now,
  projects,
  open,
}: {
  data: OfficeView
  now: number
  projects?: Project[]
  open: (id: string) => void
}) {
  const { t, locale, stamp } = useLanguage()
  const [period, choose] = useState<Period>('today')
  const [byProject, group] = useState(false)
  const grouped = byProject && !!projects
  const usage = data.usage
  const names = new Map(data.agents.map((a) => [a.id, a.name]))
  const u = t.consumption
  const number = (value: number) => value.toLocaleString(locale)
  const when = (value: string) => stamp.format(new Date(value))
  if (!usage)
    return (
      <section className="views usage">
        <h2>{t.usage}</h2>
        <p role="status" className="card">
          {data.usageStale ? u.stale : u.empty}
        </p>
      </section>
    )
  const result = usageSummary(usage, period, projects ?? [])
  const rows = grouped
    ? result.groups.map((g) => ({
        id: g.id,
        name: g.name ?? t.noProject,
        detail: u.coverage(g.measured, g.members),
        counts: g.measured ? g.counts : undefined,
      }))
    : result.agents.map((a) => ({
        id: a.agentId,
        name: names.get(a.agentId) ?? t.unavailable,
        detail: projects ? (a.project ?? t.noProject) : t.unavailable,
        counts: a.counts,
      }))
  const value = (counts?: UsageCounts) => (counts ? total(counts) : -1)
  rows.sort((a, b) => value(b.counts) - value(a.counts) || a.name.localeCompare(b.name, locale))
  const fields = ['claude', 'gpt', 'other', 'total'] as const
  const labels = { claude: 'Claude', gpt: 'GPT', other: u.other, total: u.total }
  const count = (values: UsageCounts | undefined, field: (typeof fields)[number]) =>
    values ? number(field === 'total' ? total(values) : values[field]) : '—'
  function included(values: UsageCounts | undefined, field: (typeof fields)[number]) {
    const amount =
      field === 'claude'
        ? values?.claudeIncluded
        : field === 'gpt'
          ? values?.gptIncluded
          : undefined
    return amount !== undefined && <small>{u.included(number(amount))}</small>
  }
  return (
    <section className="views usage">
      <div className="usage-heading">
        <h2>{t.usage}</h2>
        <small>
          {t.observed} · {when(usage.at)}
        </small>
      </div>
      <h3>{u.allowances}</h3>
      <div className="usage-accounts">
        {(['claude', 'gpt'] as const).map((provider) => {
          const report = accountWindows(usage.limits[provider], now)
          return (
            <article className="card" key={provider}>
              <div className="usage-heading">
                <strong>{provider === 'claude' ? 'Claude' : 'ChatGPT / Codex'}</strong>
                {report && (
                  <small>
                    {report.stale ? `${t.state.stale} · ` : ''}
                    {when(report.at)}
                  </small>
                )}
              </div>
              {report ? (
                report.rows.map(({ key, used, resetsAt }) => (
                  <div className="quota" key={key}>
                    <div className="usage-heading">
                      <span>{u.windows[key]}</span>
                      <b>{number(used)}%</b>
                    </div>
                    <progress
                      value={used}
                      max={100}
                      aria-label={`${labels[provider]} · ${u.windows[key]}`}
                    />
                    {resetsAt && (
                      <small>
                        {u.resets} · {when(resetsAt)}
                      </small>
                    )}
                  </div>
                ))
              ) : (
                <p>{u.noQuota}</p>
              )}
            </article>
          )
        })}
      </div>
      <p className="usage-note">{u.accountHelp}</p>
      <div className="usage-heading">
        <h3>{u.tokenTitle}</h3>
        <div className="usage-switch" role="group" aria-label={u.period}>
          {periods.map((key) => (
            <button key={key} aria-pressed={period === key} onClick={() => choose(key)}>
              {u.periods[key]}
            </button>
          ))}
        </div>
      </div>
      <div className="usage-numbers card">
        {(['total', 'claude', 'gpt', 'other'] as const).map((key) => (
          <div key={key}>
            <small>{labels[key]}</small>
            <strong>{count(result.measured ? result.counts : undefined, key)}</strong>
            {included(result.counts, key)}
          </div>
        ))}
      </div>
      <p className="usage-note">{u.tokenHelp}</p>
      {result.measured !== result.agents.length && (
        <p className="notice">
          {u.partial} · {u.coverage(result.measured, result.agents.length)}
        </p>
      )}
      <div className="usage-heading">
        <div className="usage-switch" role="group" aria-label={u.breakdown}>
          <button aria-pressed={!grouped} onClick={() => group(false)}>
            {u.byAgent}
          </button>
          <button disabled={!projects} aria-pressed={grouped} onClick={() => group(true)}>
            {u.byProject}
          </button>
        </div>
      </div>
      <p className="usage-note">{projects ? u.projectHelp : t.loadFailed}</p>
      <div className="usage-ledger card">
        <table>
          <thead>
            <tr>
              <th scope="col">{grouped ? u.project : t.role}</th>
              {fields.map((key) => (
                <th key={key} scope="col">
                  {labels[key]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">
                  {!grouped && names.has(row.id) ? (
                    <button onClick={() => open(row.id)}>
                      {row.name}
                      <ChevronRight size={14} />
                    </button>
                  ) : (
                    row.name
                  )}
                  <small>{row.detail}</small>
                </th>
                {fields.map((key) => (
                  <td key={key}>
                    <span aria-hidden="true">{labels[key]}</span>
                    {count(row.counts, key)}
                    {included(row.counts, key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
