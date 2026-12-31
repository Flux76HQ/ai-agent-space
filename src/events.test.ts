import { describe, expect, it } from 'vitest'
import { day, eventSchema, ingest, view } from './events'
import { simulator } from './simulator'
import { duration } from './clock'

const now = Date.parse('2026-12-29T13:00:00Z')
const example = {
  version: 1,
  sourceId: 'example',
  mode: 'demo',
  sequence: 1,
  eventId: 'a',
  observedAt: new Date(now).toISOString(),
  type: 'agent.snapshot',
  agentId: 'any-id',
  data: {
    name: '<img onerror=alert()>',
    state: { kind: 'offline' },
    jobs: [],
    sessions: [],
    visitors: [],
  },
}

describe('v1 wire format', () => {
  it('accepts optional usage, job identity and accumulated timing without inventing missing metrics', () => {
    const data = {
      ...example.data,
      usageSince: example.observedAt,
      tokens: 0,
      jobs: [
        {
          id: 'opaque-job',
          name: 'Report',
          next: example.observedAt,
          result: 'ok',
        },
      ],
    }
    expect(eventSchema.parse({ ...example, data }).data).toEqual(data)
    const task = {
      ...example,
      type: 'task.snapshot',
      agentId: undefined,
      data: {
        id: 'task',
        title: 'Report',
        priority: 1,
        status: 'done',
        elapsedSeconds: 90000,
      },
    }
    const { agentId, ...wire } = task
    expect(eventSchema.safeParse(wire).success).toBe(true)
    expect(
      eventSchema.safeParse({
        ...wire,
        data: { ...wire.data, elapsedSeconds: -1 },
      }).success,
    ).toBe(false)
    expect(duration(wire.data.elapsedSeconds)).toBe('25:00')
    expect(duration(3599)).toBe('00:59')
    expect(duration(0)).toBe('00:00')
    expect(duration()).toBe('—')
  })
  it('accepts plain untrusted labels, but rejects unknown payloads and incomplete states', () => {
    expect(eventSchema.parse(example)).toEqual(example)
    for (const data of [
      { ...example.data, prompt: 'not allowed' },
      { ...example.data, task: 'a'.repeat(141) },
      { ...example.data, state: { kind: 'tool' } },
      { ...example.data, state: { kind: 'waiting', urgency: -1 } },
    ])
      expect(eventSchema.safeParse({ ...example, data }).success).toBe(false)
    expect(eventSchema.safeParse({ ...example, version: 2 }).success).toBe(false)
  })
  it('never combines simulated events with live events', () => {
    const store = ingest({ agents: new Map() }, example)
    expect(() => ingest(store, { ...example, mode: 'live' })).toThrow(/separate stores/)
  })
})
describe('office state', () => {
  it('records a demo tool change without duplicating a step on each refresh', () => {
    const run = simulator(now, 'live')
    const tools = (at: number) =>
      view(run(at), at)
        .agents[2].sessionSteps.filter((s) => s.kind === 'tool')
        .map((s) => s.tool)
    expect(tools(now)).toEqual(['terminal', 'read_file'])
    expect(tools(now + 1000)).toEqual(['terminal', 'read_file'])
    expect(tools(now + 15000)).toEqual(['github', 'terminal', 'read_file'])
  })
  it('retains the observed task and session per transition, without treating the latest session as active', () => {
    const session = {
      id: 'older',
      title: 'Review',
      at: new Date(now - 60000).toISOString(),
      model: 'review-model',
      tokens: 0,
    }
    const data = {
      ...example.data,
      state: { kind: 'working' },
      task: 'Check report',
      activeSessionId: session.id,
      sessions: [{ id: 'other', title: 'Another session', at: example.observedAt }, session],
    }
    const start = ingest({ agents: new Map() }, { ...example, data })
    const same = ingest(start, {
      ...example,
      sequence: 2,
      data: { ...data, sessions: [{ ...session, tokens: 100 }] },
    })
    const changed = ingest(same, {
      ...example,
      sequence: 3,
      data: { ...data, task: 'Check release' },
    })
    const switched = ingest(changed, {
      ...example,
      sequence: 4,
      data: { ...data, task: 'Check release', activeSessionId: 'other' },
    })
    const store = ingest(switched, {
      type: 'heartbeat',
      mode: 'demo',
      version: 1,
      sourceId: 'example',
      eventId: 'beat',
      sequence: 5,
      observedAt: example.observedAt,
      data: { observing: true },
    })
    expect(view(store, now).agents[0].activity).toMatchObject([
      { sequence: 4, task: 'Check release', sessionTitle: 'Another session' },
      { sequence: 3, task: 'Check release', sessionTitle: 'Review' },
      { sequence: 1, task: 'Check report', sessionTitle: 'Review', model: 'review-model' },
    ])
    expect(view(store, now + 60001).agents[0].activeSessionId).toBeUndefined()
    expect(
      view(
        ingest(store, { ...example, sequence: 6, data: { ...data, activeSessionId: undefined } }),
        now,
      ).agents[0].activeSessionId,
    ).toBeUndefined()
    expect(
      eventSchema.safeParse({ ...example, data: { ...data, state: { kind: 'idle' } } }).success,
    ).toBe(false)
  })
  it('ignores replays, preserves desk order, and ages evidence independently of heartbeats', () => {
    const store = ingest({ agents: new Map() }, example)
    const updated = ingest(store, {
      ...example,
      sequence: 3,
      eventId: 'new',
      data: { ...example.data, state: { kind: 'working' } },
    })
    expect(ingest(updated, example)).toBe(updated)
    const next = ingest(updated, {
      version: 1,
      mode: 'demo',
      sourceId: 'example',
      eventId: 'beat',
      sequence: 4,
      type: 'heartbeat',
      observedAt: new Date(now + 60000).toISOString(),
      data: { observing: true },
    })
    expect(view(next, now + 60000).agents[0].state.kind).toBe('working')
    expect(view(next, now + 60001).agents[0].state.kind).toBe('stale')
    expect(view(next, now + 60001).connection).toBe('ok')
  })
  it('shows a connection loss rather than reporting offline agents, requests or zero totals', () => {
    const s = view(simulator(now, 'outage')(now), now)
    expect(s.connection).toBe('lost')
    expect(s.agents.every((a) => a.state.kind === 'stale' && !a.task && !a.visitors.length)).toBe(
      true,
    )
    expect(s.needs).toHaveLength(0)
    expect(s.totals).toBeUndefined()
  })
  it('sorts blocking requests by urgency, then age, and removes finished visitors', () => {
    const run = simulator(now, 'busy')
    const store = run(now)
    const s = view(store, now)
    expect(s.needs.map((a) => a.urgency)).toEqual([2, 1])
    const more = ingest(store, {
      ...example,
      sourceId: 'studio',
      sequence: 99,
      data: {
        ...example.data,
        state: {
          kind: 'waiting',
          since: new Date(now - 500000).toISOString(),
          urgency: 2,
          request: '?',
        },
      },
    })
    expect(view(more, now).needs[0].agent.id).toBe(example.agentId)
    expect(s.agents.flatMap((a) => a.visitors)).toHaveLength(1)
    expect(view(run(now + 45000), now + 45000).agents.flatMap((a) => a.visitors)).toHaveLength(0)
  })
  it('uses Amsterdam day boundaries and invalidates yesterday’s totals', () => {
    const late = Date.parse('2026-06-10T21:59:55Z')
    expect(day(late + 5000)).toBe('2026-06-11')
    expect(view(simulator(late, 'live')(late), late + 5000).totals).toBeUndefined()
  })

  it('keeps multiple open task decisions separate from the same agent’s work and expires only old evidence', () => {
    const run = simulator(now, 'attention')
    const base = run(now)
    const current = view(base, now)
    expect(current.needs[0].agent.state).toEqual({
      kind: 'tool',
      tool: 'terminal',
      command: 'npm test',
    })
    expect(current.needs[0].agent.task).toBe('Zoekfunctie bouwen')
    expect(current.needs[0].request).toMatch(/review zelf/)
    expect(current.totals?.waiting).toBe(2)
    const event = {
      version: 1,
      mode: 'demo',
      sourceId: 'studio',
      sequence: 500,
      eventId: 'new',
      observedAt: new Date(now).toISOString(),
      type: 'task.snapshot',
      data: {
        id: 'second',
        title: 'Document',
        priority: 4,
        assignee: 'p2',
        status: 'blocked',
        input: { since: new Date(now - 600000).toISOString() },
      },
    }
    const next = ingest(base, event)
    expect(view(next, now).needs.map((n) => n.key)).toEqual([
      'task:second',
      'task:review',
      'agent:p1',
    ])
    expect(
      eventSchema.safeParse({ ...event, data: { ...event.data, status: 'ready' } }).success,
    ).toBe(false)
    const { input, ...card } = event.data
    const ended = ingest(next, { ...event, sequence: 501, data: { ...card, status: 'archived' } })
    expect(view(ended, now).needs).toHaveLength(2)
    const stale = ingest(ended, {
      ...event,
      sequence: 502,
      type: 'heartbeat',
      observedAt: new Date(now + 61000).toISOString(),
      data: { observing: true },
    })
    expect(view(stale, now + 61000).needs).toHaveLength(0)
    const fresh = ingest(stale, {
      ...event,
      sequence: 503,
      observedAt: new Date(now + 61000).toISOString(),
    })
    expect(view(fresh, now + 61000).needs[0].agent.state.kind).toBe('stale')
  })

  it('keeps possible questions and expired prompts separate from confirmed requests', () => {
    const store = simulator(now, 'live')(now)
    const since = new Date(now).toISOString()
    const signal = {
      ...example,
      sourceId: 'studio',
      sequence: 90,
      data: {
        ...example.data,
        state: { kind: 'waiting', request: 'Check', urgency: 2, since },
        notices: [
          { kind: 'input', label: 'Check', since },
          { kind: 'question', label: 'Discord', since },
        ],
      },
    }
    const open = ingest(store, signal)
    const current = view(open, now)
    expect(current.questions).toHaveLength(1)
    expect(current.unconfirmed).toHaveLength(0)
    expect(current.needs).toHaveLength(2)
    const later = ingest(open, {
      type: 'heartbeat',
      sourceId: 'studio',
      mode: 'demo',
      version: 1,
      sequence: 91,
      eventId: 'beat',
      observedAt: new Date(now + 61000).toISOString(),
      data: { observing: true },
    })
    const stale = view(later, now + 61000)
    expect(stale.needs).toHaveLength(0)
    expect(stale.unconfirmed).toHaveLength(1)
    expect(stale.questions[0].stale).toBe(true)
    expect(view(later, now + 125000).questions).toHaveLength(0)
    const answered = ingest(later, {
      ...signal,
      sequence: 92,
      eventId: 'updated',
      data: example.data,
    })
    expect(view(answered, now + 61000).unconfirmed).toHaveLength(0)
    expect(view(answered, now + 61000).questions).toHaveLength(0)
  })
})
