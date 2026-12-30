import { z } from 'zod'

const id = z.string().trim().min(1).max(96)
const text = z.string().trim().min(1).max(140)
const time = z.iso.datetime()
const count = z.int().nonnegative()
const step = z.strictObject({
  at: time,
  kind: z.enum([
    'created',
    'assigned',
    'claimed',
    'spawned',
    'heartbeat',
    'commented',
    'blocked',
    'dependency_wait',
    'unblocked',
    'block_loop_detected',
    'review_requested',
    'changes_requested',
    'completed',
    'crashed',
    'timed_out',
    'gave_up',
    'thinking',
    'working',
    'attempt_failed',
    'tool',
    'returned',
  ]),
  note: text.optional(),
  tool: z
    .enum([
      'terminal',
      'files',
      'browser',
      'github',
      'read_file',
      'write_file',
      'patch',
      'search_files',
      'process_manage',
    ])
    .optional(),
  command: z
    .string()
    .max(48)
    .regex(/^[a-z0-9 -]+(?: …)?$/)
    .optional(),
  outcome: z.enum(['ok', 'error', 'blocked', 'cancelled']).optional(),
  ms: count.max(86400000).optional(),
})
const state = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('working') }),
  z.strictObject({ kind: z.literal('thinking') }),
  z.strictObject({ kind: z.literal('tool'), tool: z.enum(['terminal', 'browser', 'files', 'github']) }),
  z.strictObject({ kind: z.literal('handoff'), target: id }),
  z.strictObject({ kind: z.literal('meeting') }),
  z.strictObject({ kind: z.literal('waiting'), urgency: count, since: time, request: text }),
  z.strictObject({ kind: z.literal('error'), reason: text }),
  z.strictObject({ kind: z.literal('idle') }),
  z.strictObject({ kind: z.literal('offline') }),
  z.strictObject({ kind: z.literal('unknown') }),
])
const profile = z.strictObject({
  name: text,
  role: text.optional(),
  state,
  task: text.optional(),
  model: text.optional(),
  tokens: count.optional(),
  usageSince: time.optional(),
  notices: z
    .array(
      z.strictObject({
        kind: z.enum(['question', 'input']),
        since: time,
        label: text,
      }),
    )
    .max(2)
    .optional(),
  visitors: z.array(z.strictObject({ id, role: text })).max(12),
  sessions: z.array(z.strictObject({ id, title: text, at: time })).max(8),
  jobs: z
    .array(
      z.strictObject({
        id: id.optional(),
        name: text,
        next: time,
        result: z.enum(['ok', 'error', 'unknown']),
      }),
    )
    .max(12),
  lastError: text.optional(),
})
const envelope = {
  version: z.literal(1),
  sourceId: id,
  sequence: count,
  eventId: id,
  observedAt: time,
  mode: z.enum(['demo', 'live']),
}
export const eventSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...envelope, type: z.literal('agent.snapshot'), agentId: id, data: profile }),
  z.strictObject({
    ...envelope,
    type: z.literal('task.snapshot'),
    data: z
      .strictObject({
        id,
        title: text,
        assignee: id.optional(),
        priority: z.int(),
        status: z.enum(['triage', 'todo', 'ready', 'running', 'blocked', 'review', 'done', 'archived']),
        input: z.strictObject({ since: time, request: text.optional() }).optional(),
        steps: z.array(step).max(24).optional(),
        elapsedSeconds: count.optional(),
      })
      .refine((task) => !task.input || (task.status === 'blocked' && !!task.assignee)),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal('day.snapshot'),
    data: z.strictObject({
      day: z.iso.date(),
      done: count.nullable(),
      failed: count.nullable(),
      running: count.nullable(),
      waiting: count.nullable(),
    }),
  }),
  z.strictObject({
    ...envelope,
    type: z.literal('heartbeat'),
    data: z.strictObject({ observing: z.boolean() }),
  }),
])
export type SpaceEvent = z.infer<typeof eventSchema>
export type Profile = z.infer<typeof profile>
export type State = Profile['state'] | { kind: 'stale' }
export type Agent = Omit<Profile, 'state'> & {
  id: string
  state: State
  observedAt: string
  activity: { state: State; at: string }[]
}
type Observation = { at: string; sequence: number }
export type Task = Extract<SpaceEvent, { type: 'task.snapshot' }>['data'] & Observation
export interface Space {
  sourceId?: string
  mode?: SpaceEvent['mode']
  agents: Map<string, { agent: Agent; sequence: number }>
  tasks?: Map<string, Task>
  heartbeat?: Observation & { observing: boolean }
  totals?: Observation & Extract<SpaceEvent, { type: 'day.snapshot' }>['data']
}

export function ingest(space: Space, input: unknown): Space {
  const e = eventSchema.parse(input)
  if (space.sourceId && (space.sourceId !== e.sourceId || space.mode !== e.mode)) {
    throw Error('Different sources and demo/live data require separate stores')
  }
  const next = { ...space, sourceId: e.sourceId, mode: e.mode }
  const stamp = { at: e.observedAt, sequence: e.sequence }
  if (e.type === 'task.snapshot') {
    const tasks = new Map(space.tasks)
    if ((tasks.get(e.data.id)?.sequence ?? -1) >= e.sequence) return space
    tasks.delete(e.data.id)
    tasks.set(e.data.id, { ...e.data, ...stamp })
    if (tasks.size > 500) tasks.delete(tasks.keys().next().value!)
    return { ...next, tasks }
  }
  if (e.type === 'heartbeat' || e.type === 'day.snapshot') {
    const key = e.type === 'heartbeat' ? 'heartbeat' : 'totals'
    const previous = space[key]
    if (previous && previous.sequence >= e.sequence) return space
    return { ...next, [key]: { ...stamp, ...e.data } }
  }
  const old = space.agents.get(e.agentId)
  if (old && old.sequence >= e.sequence) return space
  const state = e.data.state
  const history = old?.agent.activity ?? []
  const activity =
    JSON.stringify(old?.agent.state) === JSON.stringify(state)
      ? history
      : [{ state, at: e.observedAt }, ...history].slice(0, 8)
  const agent = { ...e.data, id: e.agentId, observedAt: e.observedAt, activity }
  return { ...next, agents: new Map(space.agents).set(e.agentId, { agent, sequence: e.sequence }) }
}

export const zone = 'Europe/Amsterdam'
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: zone })
export const day = (ms: number) => calendar.format(ms)
export function view(space: Space, now: number) {
  const fresh = (at: string) => now - Date.parse(at) <= 60_000 && Date.parse(at) <= now
  const connected = space.heartbeat && fresh(space.heartbeat.at)
  const observing = connected && space.heartbeat?.observing
  const agents: Agent[] = Array.from(space.agents.values(), ({ agent }) => {
    const notices = agent.notices?.filter(({ kind, since }) => {
      const age = now - Date.parse(since)
      return observing && age >= 0 && age <= 86_400_000 && (kind === 'question' || age > 60_000)
    })
    return observing && fresh(agent.observedAt)
      ? { ...agent, notices }
      : { ...agent, notices, state: { kind: 'stale' }, task: undefined, visitors: [] }
  })
  const tasks = Array.from(space.tasks?.values() ?? [], (task) => ({
    ...task,
    stale: !observing || !fresh(task.at),
  }))
    .filter((task) => task.status !== 'archived')
    .sort((a, b) => b.priority - a.priority)
  const needs: {
    key: string
    agent: Agent
    since: string
    urgency: number
    request?: string
    title?: string
  }[] = []
  const owners = new Map(agents.map((a) => [a.id, a]))
  for (const agent of agents) {
    if (agent.state.kind === 'waiting') needs.push({ key: `agent:${agent.id}`, agent, ...agent.state })
  }
  for (const task of tasks) {
    if (task.stale || !task.input || Date.parse(task.input.since) > now) continue
    const agent = task.assignee && owners.get(task.assignee)
    if (agent)
      needs.push({
        key: `task:${task.id}`,
        agent,
        title: task.title,
        urgency: Math.max(0, task.priority),
        ...task.input,
      })
  }
  needs.sort((a, b) => b.urgency - a.urgency || Date.parse(a.since) - Date.parse(b.since))
  const notices = agents
    .flatMap((agent) =>
      (agent.notices ?? []).map((notice) => ({
        ...notice,
        agent,
        stale: !fresh(notice.since),
      })),
    )
    .sort((a, b) => Date.parse(b.since) - Date.parse(a.since))
  const totals = space.totals
  return {
    agents,
    needs,
    questions: notices.filter((n) => n.kind === 'question'),
    unconfirmed: notices.filter((n) => n.kind === 'input'),
    tasks,
    mode: space.mode,
    connection: !connected ? 'lost' : observing ? 'ok' : 'blind',
    totals:
      observing && totals && fresh(totals.at) && totals.day === day(now)
        ? { ...totals, waiting: needs.length || (totals.waiting === null ? null : 0) }
        : undefined,
  } as const
}
export type OfficeView = ReturnType<typeof view>
