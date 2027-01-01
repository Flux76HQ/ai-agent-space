# Office events v1

[English](EVENTS.md) · [Nederlands](EVENTS.nl.md)

The executable contract is `eventSchema` in `src/events.ts`. A source sends one
strict object per observation. Unknown keys fail validation, including in nested
objects. This is an allowlist, **not** a free-text secret scrubber. Collectors must
remove sensitive content locally. The server accepts only `live` with its configured
`SOURCE_ID`; the example below is a local simulator event.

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
time. The projection ignores equal or older sequence numbers per agent, task,
heartbeat, day and usage stream. Each store holds one source and one mode (`demo` or `live`).
POST an ordered JSON array to `/api/v1/events`. A 204 acknowledges the SQLite
transaction, not individual items. Retry using identical sequence numbers and IDs.
The server checks retained event IDs and persists sequence watermarks per stream.
History retains 500 agent observations per source, plus the latest snapshot for
each agent, the heartbeat, totals, usage and up to 500 recent task snapshots. The
authenticated `/api/v1/live` stream starts with a `snapshot` array and emits
`update` arrays; reconnects rebuild the projection from the retained snapshot.

| Type | Data |
|---|---|
| `heartbeat` | `observing` boolean: collector reachable and able to observe the source are separate facts. |
| `usage.snapshot` | Latest complete usage report per source: Amsterdam `day`, `agents` and `limits`. Replace, never sum snapshots. |
| `day.snapshot` | `day` (Amsterdam YYYY-MM-DD), `done`, `failed` (distinct completed and terminally failed tasks today), `running` and `waiting` (current totals). Each count may be null. |
| `agent.snapshot` | Envelope adds `agentId`. Full replacement with `name`, `state`, `visitors`, `sessions`, `jobs`; optional `role`, `task`, `activeSessionId`, `sessionStep`, `model`, `tokens`, `usageSince`, `lastError`, `notices`. Omission clears a prior optional value. |
| `task.snapshot` | `id`, `title`, optional `assignee` agent ID, integer `priority` and `status`: `triage`, `todo`, `ready`, `running`, `blocked`, `review`, `done` or `archived`. Optional `input` is valid only on assigned, blocked cards. An archive removes the card from the board. |

`state.kind` is `working`, `thinking`, `tool` (requires `tool`: `terminal`, `browser`,
`files` or `github`), `handoff` (requires `target` agent ID), `meeting`, `waiting` (requires
`request`, integer `urgency` and UTC `since`), `error` (requires `reason`), `idle`,
`offline` or `unknown`. Higher urgency first, then oldest request. Tool and model
activity are observable actions, not inferred reasoning. An absent agent signal
is not proof of idle or offline.

`activeSessionId` is the opaque session reference of the observed `working`,
`thinking`, `tool` or `waiting` signal. A board heartbeat or the most recent
database row alone cannot set it. A matching `sessions[].id` supplies title,
start time and optional `model` and `tokens`. The active session can be older
than the newest session or absent from the eight rows. The latter case shows
only a short reference, never another session's metadata. Stale observations
clear the active reference. A terminal `tool` state may carry `command` using
the same short label rules as task steps; raw arguments and output are excluded.

### Read-only session history

An observer-triggered snapshot can include a single `data.sessionStep` with
its own opaque `sessionId`, UTC `at` and `kind`. It describes the event, not
necessarily the agent's most urgent current state or its `activeSessionId`.
Periodic scans do not repeat it. An omitted step does not erase history.

- `thinking`, `working`, `attempt_failed`: model request started, returned or failed.
- `tool`, `returned`: optional `tool`, `command`, `outcome`, `ms` use the
  task-step vocabulary below. `task` is an optional filtered title for an
  exact profile, board and run match.
- `ask`, `answer`, `question`: input requested, resolved, or a possible Discord
  question. Only request categories `approval`, `clarify`, `sudo`, `input`
  are used as `code`, not the request or answer text.
- `join`, `leave`: visitor started or stopped.
- `end`: end of one turn, not necessarily of the session. Optional `outcome`
  and `code` (`rate_limit`, `billing`, `timeout`, `server_error`, `overloaded`,
  `failed`) report only known results.

SQLite retains the latest 10,000 accepted step records per source in a
separate bounded index. Owner-only `GET /api/v1/session-steps?agent=…&session=…`
returns up to 200 records for that pair in the configured live source, each
with the parent event `sequence` for deduplication against SSE. No write
route exists. No prompt, reply, raw argument, file, reasoning or output is
part of the session log.

### Task and request details

`waiting` describes a live blocking prompt, not the backlog of an agent.
`task.snapshot.data.input` carries UTC `since` and an optional safe, short
`request` (at most 140 characters). Its presence identifies a task requiring
human input even if the reason was withheld. Omission clears that task's request.
This signal cannot change a character's state, current task or activity history.
Each fresh request for a known assignee counts separately, including multiple
cards for the same agent. Task urgency is `max(0, priority)`. The wall and list
use the same fresh requests. Both `since` values describe age; freshness uses
the respective snapshot's `observedAt`. A successful board read can verify
an old request even when the agent itself has gone stale. A heartbeat cannot.

Optional `task.snapshot.data.steps` is an ordered list (newest first, up to
24 items) belonging to this card, not its assignee's general activity. Each
entry has `at` (UTC) and a `kind` from the strict `step` schema in `src/events.ts`.
Board events can carry a short locally filtered `note`. A `tool`/`returned`
step can carry a `tool` category, safe `command` label, `outcome` (`ok`, `error`,
`blocked`, `cancelled`) and elapsed `ms`. An ellipsis marks omitted arguments.
Model activity records only lifecycle phases. There are no request bodies,
private reasoning or execution results here. A missing history is unknown.

Optional `task.snapshot.data.elapsedSeconds` is a nonnegative integer: total
execution time across all recorded attempts, including retries, not wall-clock
age since creation. The collector sums Hermes `task_runs`; completed runs use
their end time, current runs use fresh heartbeat evidence and freeze at their
last heartbeat when it expires. Waiting gaps between attempts are excluded.
Missing or inconsistent run history is unknown, not zero. The UI displays
hours and minutes without wrapping at 24 hours; stale values remain marked.

Owner chat is a separate opt-in transport, not an office event type. The
authenticated SSE stream also sends `event: unread` with an integer unread
count on connection and chat changes, signaling an open chat to refresh.
No chat text is included in the stream, task snapshots or collector outbox.

Optional `notices` holds up to two advisory records per agent. Each has `kind`
(`question` or `input`), UTC `since` and a short `label`. `question` is a
possible question, not proof of a wait. `input` records an unresolved prompt
and appears separately only once it is older than 60 seconds. These records
never change agent state or confirmed counts. The UI hides them on source
loss and after 24 hours. The next snapshot without a notice clears it.

Only an explicit `meeting` observation seats an agent at the shared table.
The simulator emits it in the meeting and break scenario. The Hermes 1.1.1
collector uses local participation in a running hosted Group Chat discussion.
Concurrent tasks, mere membership, a direct message or a handoff are not
evidence of a meeting. No room identifiers or transcript are sent to the server.

Visitors have `id` and `role`; removing one from the next snapshot ends its visit.
Sessions carry `id`, `title`, UTC `at`; jobs have `name`, UTC `next`, `result`
(`ok`, `error`, `unknown`) and an optional opaque `id`. The Hermes collector uses
the first 24 hexadecimal characters of SHA-256 of the full local cron job ID.
This identifies duplicate-name jobs without exporting local IDs or prompts.
Planning actions require this ID and prepare an owner-reviewed chat request;
they never modify the collector, snapshots or local cron files directly.
Short display text is 1–140 characters. `tokens` is an optional reported count,
never currency. The Hermes collector reports input plus output tokens for the
most recently started session, including zero; `model` belongs to that session
and optional UTC `usageSince` identifies its start. This is not a daily total
or a provider billing/quota window. No prompt, answer, tool arguments,
file content, environment or raw exception fields. Text is rendered as text nodes
or painted on local canvases, not interpreted as markup.

After 60 seconds an observation becomes `stale` locally. No heartbeat can extend
an agent's lifetime. Stale requests and tasks leave the current view, and the last
observation remains visible. A stale heartbeat invalidates all current states;
`observing: false` denotes a reachable collector without source visibility. Daily
figures also expire at local midnight. History retains eight transitions per agent.
A change of state, task or active session starts a new entry. A repeated
observation can fill in session metadata without changing the transition time.

## Usage snapshot

`data.day` is `YYYY-MM-DD`. `agents` contains 1–500 unique `agentId` values.
Each item may have `periods` with four required sets: `today`, `week` (7 days),
`month` (30 days) and `all`. They count retained sessions by start date, not
per-call timestamps. Each set holds nonnegative integers `claude`, `gpt` and
`other` (input + output), each at most `floor((2^53-1)/1500)`. Optional
`claudeIncluded` and `gptIncluded` are confirmed subscription subsets, never
additional tokens. Omit `periods` when counters are unavailable. The client
joins opaque IDs to the current project assignments. A stale heartbeat,
an observation older than 60 seconds or a day change hides the report.

`limits` may be empty. Optional `claude` and `gpt` objects contain a UTC
`at` and at least one window: `session`, `week`, or (Claude only) `sonnet`
and `opus`. A window has `used` (0–100 percent, decimals allowed) and
optional UTC `resetsAt`. The fetch timestamp is independent of the snapshot
time. Mark readings stale after 60 seconds; omit future readings, those
older than 15 minutes and windows past reset. No plan, account identity,
raw provider response or credential is part of the contract.

## Collector conventions

The [collector](collector/README.md) emits the same contract. Session, profile
and task IDs are opaque local digests. For a fixed caption in a display field
(`name`, `role`, `title`, `task`, `request`, `reason`, `label` or `lastError`), producers
may use the reserved `@space:` prefix followed by `agent`, `visitor`, `session`,
`job`, `task`, `discussion`, `discord-question`, `input`, `clarify`, `approval`, `sudo`, `failed`, `tool`,
`rate_limit`, `billing`, `timeout`, `server_error` or `overloaded`. The Dutch
catalogue translates these exact captions; unknown text stays plain text.
This allows a request or failure to be classified without transmitting its text.
No collector-specific route, provider SDK or credentials are needed in the browser.
