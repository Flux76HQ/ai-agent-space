import type { UsageCounts, UsageData } from './events'
import type { Project } from './people'

export const periods = ['today', 'week', 'month', 'all'] as const
export type Period = (typeof periods)[number]
export const total = (n: UsageCounts) => n.claude + n.gpt + n.other
export const windows = ['session', 'week', 'opus', 'sonnet'] as const

export function accountWindows(report: UsageData['limits']['claude'], now: number) {
  if (!report) return
  const age = now - Date.parse(report.at)
  if (age < 0 || age > 900_000) return
  const rows = windows.flatMap((key) => {
    const window = report[key]
    if (!window || (window.resetsAt && Date.parse(window.resetsAt) <= now)) return []
    return [{ key, ...window }]
  })
  return rows.length ? { at: report.at, stale: age > 60_000, rows } : undefined
}

export function usageSummary(data: UsageData, period: Period, projects: Project[]) {
  const assignments = new Map(projects.flatMap((p) => p.members.map((id) => [id, p] as const)))
  const empty = (): UsageCounts => ({ claude: 0, gpt: 0, other: 0 })
  const counts = empty()
  const groups = new Map<
    string,
    { name?: string; counts: UsageCounts; measured: number; members: number }
  >()
  const agents = data.agents.map(({ agentId, periods }) => {
    const project = assignments.get(agentId)
    const id = project?.id ?? ''
    const group = groups.get(id) ?? {
      name: project?.name,
      counts: empty(),
      measured: 0,
      members: 0,
    }
    groups.set(id, group)
    group.members++
    const values = periods?.[period]
    if (values) {
      group.measured++
      for (const key of ['claude', 'gpt', 'other'] as const) {
        counts[key] += values[key]
        group.counts[key] += values[key]
      }
      for (const key of ['claudeIncluded', 'gptIncluded'] as const) {
        if (values[key] === undefined) continue
        counts[key] = (counts[key] ?? 0) + values[key]
        group.counts[key] = (group.counts[key] ?? 0) + values[key]
      }
    }
    return { agentId, project: project?.name, counts: values }
  })
  const measured = agents.filter((a) => a.counts).length
  return { counts, measured, agents, groups: [...groups].map(([id, group]) => ({ id, ...group })) }
}
