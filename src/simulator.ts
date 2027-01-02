import { day, ingest, type Profile, type SpaceEvent, type UsageData } from './events'
import { nl, type Messages } from './nl'

export const scenarios = [
  'live',
  'walk',
  'social',
  'attention',
  'busy',
  'garden',
  'stale',
  'outage',
] as const
export type Scenario = (typeof scenarios)[number]
const iso = (ms: number) => new Date(ms).toISOString()

export function simulator(start: number, scenario: Scenario, t: Messages = nl) {
  let sequence = 0
  let space: Parameters<typeof ingest>[0] = { agents: new Map() }
  const send = (payload: Pick<SpaceEvent, 'type' | 'data'> & { agentId?: string }, at: number) => {
    sequence++
    space = ingest(space, {
      ...payload,
      sourceId: 'studio',
      version: 1,
      mode: 'demo',
      observedAt: iso(at),
      sequence,
      eventId: `demo-${sequence}`,
    })
  }
  function generate(now: number, warmup = false) {
    const tick = Math.floor((now - start) / 5000)
    const phase = ((tick % 12) + 12) % 12
    const tools = ['terminal', 'github', 'files', 'browser'] as const
    const states: Profile['state'][] = [
      scenario === 'walk' || (phase >= 6 && phase <= 7)
        ? { kind: 'handoff', target: 'p1' }
        : { kind: 'working' },
      { kind: 'waiting', request: t.release, urgency: 2, since: iso(start - 240_000) },
      { kind: 'tool', tool: tools[Math.floor(phase / 3)] },
      { kind: 'error', reason: t.failure },
      { kind: 'thinking' },
      { kind: 'idle' },
      { kind: 'offline' },
      { kind: 'working' },
      { kind: 'unknown' },
      { kind: 'waiting', request: t.backup, urgency: 1, since: iso(start - 360_000) },
      { kind: 'tool', tool: 'browser' },
      { kind: 'handoff', target: 'p10' },
    ]
    if (scenario === 'stale') states[4] = { kind: 'unknown' }
    if (scenario === 'social') {
      for (let i = 0; i < 7; i++)
        states[i] = {
          kind: phase < 3 ? (i % 2 ? 'idle' : 'meeting') : phase < 6 ? 'idle' : 'working',
        }
    }
    const at = scenario === 'outage' && !warmup ? start - 90_000 : now
    send({ type: 'heartbeat', data: { observing: true } }, at)
    if (scenario === 'garden') {
      for (let i = states.length; i < 40; i++) {
        states.push({
          kind:
            i % 7 === 0 ? 'meeting' : i % 9 === 0 ? 'idle' : i % 4 === 0 ? 'thinking' : 'working',
        })
      }
    }
    const active = states.slice(0, scenario === 'busy' || scenario === 'garden' ? states.length : 7)
    const readings: UsageData['agents'] = []
    active.forEach((status, i) => {
      const [base, role, title] = t.fixtures[i % t.fixtures.length]
      const name =
        i < t.fixtures.length
          ? base
          : `${t.demoPrefixes[Math.floor(i / t.fixtures.length) - 1]}-${base}`
      const state = warmup && status.kind !== 'offline' ? ({ kind: 'working' } as const) : status
      if (state.kind === 'tool' && state.tool === 'terminal') state.command = 'npm test'
      const task = ['offline', 'idle', 'unknown'].includes(state.kind) ? undefined : title
      const model = ['GPT-5', 'Sonnet 4', 'Gemini 2.5 Pro'][i % 3]
      const tokens = 8400 + i * 723 + Math.max(0, tick) * (state.kind === 'tool' ? 62 : 0)
      const counts = (factor: number) => ({
        claude: i % 3 === 1 ? tokens * factor : 0,
        gpt: i % 3 === 0 ? tokens * factor : 0,
        claudeIncluded: i % 3 === 1 ? tokens * factor : undefined,
        gptIncluded: i % 3 === 0 ? tokens * factor : undefined,
        other: i % 3 === 2 ? tokens * factor : 0,
      })
      readings.push({
        agentId: `p${i}`,
        periods: { today: counts(1), week: counts(5), month: counts(17), all: counts(28) },
      })
      const data: Profile = {
        name,
        role,
        state,
        task,
        model,
        tokens,
        activeSessionId: ['working', 'thinking', 'tool', 'waiting'].includes(state.kind)
          ? `s${i}`
          : undefined,
        usageSince: iso(start - 1200000),
        visitors:
          !warmup && i === 2 && state.kind === 'tool' && phase < 8
            ? [{ id: 'child', role: t.visitor }]
            : [],
        sessions: [
          { id: `s${i}`, title, at: iso(start - 1200000), model, tokens },
          { id: `m${i}`, title: t.session, at: iso(start - 5400000) },
        ],
        jobs: [
          {
            id: `job${i}`,
            name: i % 2 ? t.reports : t.job,
            next: iso(start + (i + 1) * 3600000),
            result: i === 3 ? 'error' : 'ok',
          },
        ],
        lastError: state.kind === 'error' ? state.reason : undefined,
      }
      if (scenario === 'attention' && !warmup) {
        if (i === 0)
          data.notices = [{ kind: 'question', since: iso(start), label: t.discordQuestion }]
        if (i === 5)
          data.notices = [{ kind: 'input', since: iso(start - 180_000), label: t.clarification }]
      }
      if (warmup && status.kind !== 'offline') {
        const steps: NonNullable<Profile['sessionStep']>[] = [
          { sessionId: `m${i}`, at: iso(start - 5300000), kind: 'end', outcome: 'ok' },
          { sessionId: `s${i}`, at: iso(at - 9000), kind: 'thinking', task: title },
          { sessionId: `s${i}`, at: iso(at - 4000), kind: 'tool', tool: 'read_file', task: title },
          {
            sessionId: `s${i}`,
            at: iso(at - 3700),
            kind: 'returned',
            tool: 'read_file',
            outcome: 'ok',
            ms: 300,
          },
        ]
        for (const sessionStep of steps)
          send({ type: 'agent.snapshot', agentId: `p${i}`, data: { ...data, sessionStep } }, at)
        data.sessionStep = { sessionId: `s${i}`, at: iso(at), kind: 'working', task: title }
      } else if (
        !warmup &&
        scenario !== 'outage' &&
        JSON.stringify(space.agents.get(`p${i}`)?.agent.state) !== JSON.stringify(state)
      ) {
        const base = { sessionId: `s${i}`, at: iso(at), task }
        if (state.kind === 'tool') data.sessionStep = { ...base, ...state }
        else if (state.kind === 'waiting')
          data.sessionStep = { ...base, kind: 'ask', code: 'approval' }
        else if (state.kind === 'error')
          data.sessionStep = { ...base, kind: 'end', code: 'failed', outcome: 'error' }
        else if (state.kind === 'thinking') data.sessionStep = { ...base, kind: 'thinking' }
        else if (state.kind === 'idle') data.sessionStep = { ...base, kind: 'end', outcome: 'ok' }
      }
      send(
        { type: 'agent.snapshot', agentId: `p${i}`, data },
        scenario === 'stale' && i === 0 && !warmup ? start - 95000 : at,
      )
      send(
        {
          type: 'task.snapshot',
          data: {
            id: `t${i}`,
            title,
            assignee: `p${i}`,
            priority: i === 1 ? 5 : 1,
            elapsedSeconds: 3900 + i * 120,
            steps:
              i === 2
                ? [
                    { at: iso(at), kind: 'tool', tool: 'terminal', command: 'npm test' },
                    { at: iso(at - 4000), kind: 'heartbeat', note: t.demoProgress },
                    { at: iso(at - 6000), kind: 'working' },
                    { at: iso(at - 11000), kind: 'thinking' },
                    {
                      at: iso(at - 20000),
                      kind: 'returned',
                      tool: 'terminal',
                      command: 'git diff …',
                      outcome: 'ok',
                      ms: 120,
                    },
                    { at: iso(at - 60000), kind: 'spawned' },
                  ]
                : i === 3
                  ? [
                      { at: iso(at), kind: 'blocked', note: t.failure },
                      {
                        at: iso(at - 1300),
                        kind: 'returned',
                        tool: 'terminal',
                        command: 'npm test',
                        outcome: 'error',
                        ms: 3100,
                      },
                    ]
                  : i === 5 && state.kind === 'idle'
                    ? [
                        { at: iso(start - 420_000), kind: 'completed', note: t.demoAccessResult },
                        {
                          at: iso(start - 440_000),
                          kind: 'returned',
                          tool: 'terminal',
                          command: 'npm test',
                          outcome: 'ok',
                          ms: 3100,
                        },
                        { at: iso(start - 4_920_000), kind: 'spawned' },
                        { at: iso(start - 4_930_000), kind: 'assigned' },
                      ]
                    : undefined,
            status:
              state.kind === 'waiting' || state.kind === 'error'
                ? 'blocked'
                : state.kind === 'idle'
                  ? 'done'
                  : state.kind === 'offline'
                    ? 'ready'
                    : state.kind === 'unknown'
                      ? 'triage'
                      : 'running',
          },
        },
        scenario === 'stale' && i === 0 && !warmup ? start - 95000 : at,
      )
    })
    const limit = (used: number, hours: number) => ({
      used,
      resetsAt: iso(start + hours * 3600000),
    })
    send(
      {
        type: 'usage.snapshot',
        data: {
          day: day(at),
          agents: readings,
          limits: {
            claude: { at: iso(at), session: limit(42, 2), week: limit(68, 39) },
            gpt: { at: iso(at), session: limit(28, 3), week: limit(51.5, 89) },
          },
        },
      },
      scenario === 'stale' ? start - 95000 : at,
    )
    const extraRequest = scenario === 'attention' && !warmup
    if (extraRequest) {
      send(
        {
          type: 'task.snapshot',
          data: {
            id: 'review',
            title: t.reviewTitle,
            assignee: 'p2',
            status: 'blocked',
            priority: 3,
            input: { since: iso(start - 14400000), request: t.reviewQuestion },
          },
        },
        at,
      )
    }
    send(
      {
        type: 'day.snapshot',
        data: {
          day: day(at),
          done: 18,
          failed: 1,
          running:
            scenario === 'stale'
              ? null
              : active.filter((s) =>
                  ['working', 'thinking', 'tool', 'handoff', 'meeting'].includes(s.kind),
                ).length,
          waiting: active.filter((s) => s.kind === 'waiting').length + Number(extraRequest),
        },
      },
      at,
    )
    return space
  }
  generate(start - 300000, true)
  return (now: number) => generate(now)
}
