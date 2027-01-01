import { expect, it } from 'vitest'
import { day, eventSchema, ingest, view, type UsageData } from './events'
import { accountWindows, total, usageSummary } from './usageSummary'

const now = Date.parse('2027-01-01T22:59:45Z')
const at = (offset: number) => new Date(now + offset).toISOString()
const make = (claude: number, gpt: number) => ({ claude, gpt, other: 3 })
const periods = {
  today: make(30, 10),
  week: { ...make(50, 40), gptIncluded: 20 },
  month: make(75, 60),
  all: make(130, 90),
}
const data: UsageData = {
  day: day(now),
  agents: [{ agentId: 'a', periods }, { agentId: 'b', periods }, { agentId: 'c' }],
  limits: { gpt: { at: at(0), week: { used: 10.5, resetsAt: at(120000) } } },
}
const event = {
  version: 1,
  mode: 'live',
  sourceId: 'office',
  type: 'usage.snapshot',
  observedAt: at(0),
  eventId: 'reading',
  sequence: 2,
  data,
}

it('uses the newest usage snapshot only and expires at Amsterdam midnight or on lost evidence', () => {
  const online = ingest(
    { agents: new Map() },
    { ...event, type: 'heartbeat', eventId: 'beat', sequence: 1, data: { observing: true } },
  )
  const store = ingest(online, event)
  expect(ingest(store, { ...event, sequence: 1 })).toBe(store)
  expect(view(store, now).usage?.agents).toEqual(data.agents)
  expect(view(store, now + 16000).usage).toBeUndefined()
  expect(view(store, now + 16000).usageStale).toBe(true)
  expect(view({ ...store, heartbeat: undefined }, now).usage).toBeUndefined()
  expect(view(online, now).usageStale).toBe(false)
})

it('rejects duplicates, inflated subscription subsets, invalid percentages and unfiltered details', () => {
  for (const invalid of [
    { ...data, agents: [data.agents[0], data.agents[0]] },
    {
      ...data,
      agents: [
        { agentId: 'a', periods: { ...periods, today: { ...periods.today, gptIncluded: 11 } } },
      ],
    },
    { ...data, limits: { gpt: { at: at(0), week: { used: 101 } } } },
    { ...data, limits: { claude: { at: at(0), week: { used: 1 }, details: ['private'] } } },
    { ...data, limits: { gpt: { at: at(0), sonnet: { used: 17 } } } },
  ])
    expect(eventSchema.safeParse({ ...event, data: invalid }).success).toBe(false)
})

it('counts each profile once, treats missing counters as unknown and keeps project moves out of totals', () => {
  const project = { id: 'project', name: 'Atlas', members: ['a', 'c'] }
  const first = usageSummary(data, 'week', [project])
  expect(first.measured).toBe(2)
  expect(first.counts).toEqual({ claude: 100, gpt: 80, other: 6, gptIncluded: 40 })
  expect(total(first.counts)).toBe(186)
  expect(first.groups).toMatchObject([
    { name: 'Atlas', measured: 1, members: 2 },
    { id: '', members: 1 },
  ])
  const moved = usageSummary(data, 'week', [{ ...project, members: ['a', 'b', 'c'] }])
  expect(moved.groups[0].counts).toEqual(first.counts)
  expect(moved.groups).toHaveLength(1)
  expect(usageSummary(data, 'today', []).counts.gpt).toBe(20)
})

it('never adds quota windows or presents expired, future or missing reports as current', () => {
  const limits = { at: at(0), session: { used: 0, resetsAt: at(30000) }, week: { used: 77.3 } }
  expect(accountWindows(limits, now)?.rows).toHaveLength(2)
  expect(accountWindows(limits, now + 61000)).toMatchObject({
    stale: true,
    rows: [{ key: 'week', used: 77.3 }],
  })
  expect(accountWindows(limits, now + 901000)).toBeUndefined()
  expect(accountWindows(limits, now - 1)).toBeUndefined()
  expect(accountWindows(undefined, now)).toBeUndefined()
})
