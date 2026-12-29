# Office events v1

The executable contract is `eventSchema` in `src/events.ts`. A source sends one
strict object per observation. Unknown keys fail validation, including in nested
objects. This is an allowlist, **not** a free-text secret scrubber. No live data
is accepted by this demo.

```json
{
  "version": 1,
  "eventId": "demo-42",
  "mode": "demo",
  "sourceId": "studio",
  "sequence": 42,
  "observedAt": "2026-12-29T12:30:00Z",
  "type": "agent.snapshot",
  "agentId": "p1",
  "data": {
    "name": "Mila",
    "state": { "kind": "tool", "tool": "browser" },
    "visitors": [],
    "sessions": [],
    "jobs": []
  }
}
```

IDs are opaque (1–96 characters). `sequence` is a nonnegative, increasing integer
per source, retained on retries. `observedAt` is UTC observation time, never replay
time. The projection ignores equal or older sequence numbers per agent, heartbeat
and day stream. Each store holds one source and one mode (`demo` or `live`).
Durable server deduplication by `(sourceId,eventId)` belongs to the next stage.

| Type | Data |
|---|---|
| `heartbeat` | `observing` boolean: collector reachable and able to observe the source are separate facts. |
| `day.snapshot` | `day` (Amsterdam YYYY-MM-DD), `done`, `failed` (distinct completed and terminally failed tasks today), `running` and `waiting` (current totals). Each count may be null. |
| `agent.snapshot` | Envelope adds `agentId`. Full replacement with `name`, `state`, `visitors`, `sessions`, `jobs`; optional `role`, `task`, `model`, `tokens`, `lastError`. Omission clears a prior optional value. |

`state.kind` is `working`, `thinking`, `tool` (requires `tool`: `terminal`, `browser`,
`files` or `github`), `handoff` (requires `target` agent ID), `waiting` (requires
`request`, integer `urgency` and UTC `since`), `error` (requires `reason`), `idle`,
`offline` or `unknown`. Higher urgency first, then oldest request. Tool and model
activity are observable actions, not inferred reasoning. An absent agent signal
is not proof of idle or offline.

Visitors have `id` and `role`; removing one from the next snapshot ends its visit.
Sessions carry `id`, `title`, UTC `at`; jobs have `name`, UTC `next` and `result`
(`ok`, `error`, `unknown`). Short display text is 1–140 characters. `tokens` is
an optional reported count, never currency. No prompt, answer, tool arguments,
file content, environment or raw exception fields. Text is rendered as text nodes
or painted on local canvases, not interpreted as markup.

After 60 seconds an observation becomes `stale` locally. No heartbeat can extend
an agent's lifetime. Stale requests and tasks leave the current view, and the last
observation remains visible. A stale heartbeat invalidates all current states;
`observing: false` denotes a reachable collector without source visibility. Daily
figures also expire at local midnight. History retains eight transitions per agent.
