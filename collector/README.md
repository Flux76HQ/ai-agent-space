# Connect Hermes 1.1.1 to AI Agent Space

[English](README.md) · [Nederlands](README.nl.md)

New to Hermes? Start with [the Ubuntu setup guide](../GUIDE.md#set-up-hermes-on-ubuntu)
for the model, profiles and optional Discord gateway. If you are already
connected, [verify live data](../GUIDE.md#verify-the-first-live-observation)
before changing anything.

Choose a language at sign-in or under **Account → Language** (**Account → Taal**
in Dutch). **Automatic (browser)** follows your browser preferences with English as the
fallback. A manual choice is saved per browser, not on the Hermes VM.

Install on **the Ubuntu VM running Hermes**, as its unprivileged service user.
The small SDK plugin sends local nonblocking datagrams, not HTTP. A separate
systemd user service reads metadata locally, filters it, maintains a private
queue and initiates HTTPS to the application. Neither part starts, approves,
changes or messages agents. No Hermes API server or legacy dashboard is needed
for monitoring. The [optional owner chat](#optional-owner-chat) runs separately.

```mermaid
flowchart LR
  subgraph VM["Isolated Ubuntu VM"]
    P["Hermes SDK plugin per profile"] -->|Unix datagram| C["Collector + bounded spool"]
    M["Profile, session, job and board metadata"] -->|local read only| C
  end
  C -->|"HTTPS POST /api/v1/events"| N["Nginx Proxy Manager"]
  N --> S["Unraid: Node + SQLite"]
  B["Browser"] -->|"HTTPS + authenticated SSE"| N
```

## Before installation

1. In Dockhand keep the existing `DATA_PATH` and `APP_KEY`. Use the server
   release matching this collector. Set `OFFICE_MODE=live`, `SOURCE_ID=office`
   (or your own ID) and a dedicated random `COLLECTOR_TOKEN` of at least
   32 characters. Redeploy. Real data never mixes with DEMO. An empty office
   is normal until the first delivery.
2. For monitoring, allow outbound TCP 443 (or the chosen HTTPS port) **from
   this VM to the proxy**. Hermes may separately need access to its model
   provider and messaging services. No port forwarding towards Hermes, remote SQLite access,
   shared volume, or additional Docker network. Keep DNS and time sync working.
   See the [connection table and NPM settings](../GUIDE.md#nginx-proxy-manager-and-isolated-network).
   Only the exact event POST bypasses proxy browser login; **do not** disable
   token authentication or TLS verification. Do not send the token to Authentik.
3. From the VM, substitute the actual origin including any non-standard port:

```bash
SPACE_URL=https://agents.example.org
curl --proto '=https' --connect-timeout 5 --max-time 10 -sS -o /dev/null \
  -w 'HTTP %{http_code}\n' -H 'Content-Type: application/json' -d '[]' \
  "${SPACE_URL%/}/api/v1/events"
```

Expect **401**. A redirect means proxy login intercepted the POST. A 2xx
without a token is wrong. For a private CA use `curl --cacert` and configure
`ca_file` below; never use `-k`. A 401 does not by itself validate the token.

## Install and verify

Ubuntu 22.04 or newer, Python 3.10+, SQLite 3.35+, PyYAML, systemd user services,
a local filesystem and a normal home directory are required. No packages are
installed into the Hermes environment. As the Hermes account, install the OS
prerequisites and enable startup independent of interactive logins if needed:

```bash
sudo apt-get install python3 python3-yaml tzdata ca-certificates
sudo loginctl enable-linger "$(id -un)"
hermes profile list
```

Get the reviewed `collector/` directory from the repository. For a beta
installation, using an already authorized Git account:

```bash
git clone --branch beta --single-branch https://github.com/Flux76HQ/ai-agent-space.git
cd ai-agent-space/collector
bash setup.sh install
nano ~/.config/ai-agent-space/config.ini
```

For a stable installation, replace `beta` in the clone command with the
published `vX.Y.Z` tag that matches the portal. For an existing installation,
follow [Usage and account limits](#usage-and-account-limits) instead.

Set `origin` to `SPACE_URL`'s literal value (no path) and `source_id` to the
same value as `SOURCE_ID`. Defaults: `hermes_home = ~/.hermes` and the board at
`<hermes_home>/kanban.db`. To observe a named board, specify the absolute path
of **one** `kanban.db`. The collector discovers profile homes automatically.
The `[names]` and `[roles]` sections contain optional display overrides by
canonical profile ID. For example, uncomment `default = Henk` under `[names]`
if the default profile has no display name. Never put tokens into the INI.

In Bash, paste the same dedicated token as in Dockhand at the hidden prompt:

```bash
umask 077
read -rsp 'Collector token: ' space_token; echo
printf '%s\n' "$space_token" > ~/.config/ai-agent-space/token
unset space_token
chmod 600 ~/.config/ai-agent-space/token
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check
```

Expect a nonzero profile count and a verified **204** for an empty batch.
This checks token acceptance, not live mode or the source ID. Start the service:

```bash
systemctl --user enable --now ai-agent-space.service
systemctl --user status ai-agent-space.service
journalctl --user -u ai-agent-space.service -n 30 --no-pager
```

Open the app. Metadata should appear within a scan interval. Without fresh
evidence a desk is unknown, not offline. Then enable live signals for each
profile you choose. Review the plugin first: like any plugin it runs in the
profile's trust boundary. Validate from `collector/` using your installed Hermes:

```bash
hermes plugins manifest ./ai-agent-space --check
hermes plugins validate ./ai-agent-space --require-sdk
bash setup.sh plugin default
hermes -p default plugins enable ai-agent-space
```

Repeat the last two commands with the canonical name of each additional
profile, including profiles created later. A new profile gets a desk without
this step but needs plugin activation for live tool and input signals.
For a custom root use `bash setup.sh plugin NAME /absolute/hermes/root`
and point the Hermes CLI at the same installation. The helper copies only
the plugin files. It never edits profile configuration or restarts Hermes.
Reload active clients and restart the gateway **at a safe time**:

```bash
hermes gateway restart
hermes gateway status
```

Send a normal request through Discord, verify the right desk and activity
change, and check a clarification if one occurs naturally. No messages, voice
recordings, transcripts or tool arguments are required by this integration.
Do not assume that every client, provider or voice path emits the same hooks.

## Usage and account limits

**Upgrade the portal to 0.0.33 or newer first.** An older strict server rejects
the new `usage.snapshot` event, which can block subsequent queued observations.
Back up the private configuration and queue. From the matching `collector/`
directory, as the Hermes user, update an existing installation:

```bash
bash setup.sh update &&
/usr/bin/python3 -B "$HOME/.local/lib/ai-agent-space/collector.py" --check &&
systemctl --user is-active ai-agent-space.service
```

No plugin refresh, gateway restart, new provider key or chat bridge is required.
The monitor checks local counters in a background worker every 30 seconds.
In **Usage**, wait for the first reading. A profile without a readable
`state.db` is not counted as zero.

**Optional percentages:** first confirm the default profile can access your
subscriptions and that `~/.local/bin/hermes` is your trusted launcher.
The separate user timer is installed but not enabled automatically. Enable it
only on the Hermes host, not on the portal:

```bash
test -x "$HOME/.local/bin/hermes" &&
systemctl --user enable --now ai-agent-space-usage.timer &&
systemctl --user list-timers ai-agent-space-usage.timer
```

The first check starts after about five seconds. After a minute, rerun
`collector.py --check` as above. It reports the number of available account
reports, not the credentials or provider output. If a provider is missing,
run the corresponding command privately as the same user. Do not share the output.

```bash
hermes -p default usage --provider anthropic --json
hermes -p default usage --provider openai-codex --json
```

The timer runs these commands every five minutes, once per provider, **not
once per agent**. It uses the CLI's default profile, not a sum of multiple
logins. For custom Hermes roots, ensure the timer's `HERMES_HOME` matches
your installation. The VM needs outbound access to the provider services.
Hermes manages its own authentication and may refresh a login. The collector
does not read provider credentials. A plain API key does not establish a
Claude subscription; unsupported windows and failed requests stay unknown.
The helper retains only known window identifiers, percentages and timestamps
in a private `~/.local/state/ai-agent-space/limits.json` file. The monitor
validates it again, never forwarding raw JSON, account details or plan text.
Disable with `systemctl --user disable --now ai-agent-space-usage.timer`.
Readings age out within 15 minutes or at the reported reset.

The token ledger sums `sessions.input_tokens + output_tokens` by session
start in Amsterdam. It uses `session_model_usage` for main and voice turns
where present, never adding those rows on top of session totals. Without
route counters, it uses the recorded session model. Residual or conflicting
counts go to **Other / unknown**. Independent auxiliary calls, cache counters
and reasoning counters are not added. Only `billing_mode=subscription_included`
confirms an included subset. This is a usage summary, not an invoice.

Hermes 1.1.1 references: [usage CLI](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/reference/cli-commands.md#hermes-usage),
[account windows](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/agent/account_usage.py),
[session counters](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/conversation/_store/usage.py)
and [billing routes](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/agent/usage_pricing.py).

## Requests and Discord questions

**Upgrade the app to 0.0.13 or newer before the collector.** Earlier strict
servers reject `task.snapshot.data.steps`. The new server accepts older
collectors. Use the [update steps](#update-rotate-stop-or-remove) including
`refresh-plugins` to activate detailed task observations for new workers.

- **Needs you** counts confirmed requests. An assigned
  `blocked` card with `block_kind=needs_input` remains visible while the
  collector can verify it on the board. The most recent block timestamp
  determines its age, or the first observation if no event time is available.
  Ordinary dependencies, reviews and generic blocks do not imply a human wait.
  The [latest blocked event](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py)
  supplies `payload.reason` only for `kind=needs_input`. The collector skips
  payloads above 4 KiB and omits missing, malformed, sensitive, multi-line,
  duplicate-title or oversized reasons. It sends at most 140 UTF-16 units
  of printable text, never the whole event, task body or comment thread.
  Keep reasons short and free of private details. The portal cannot infer
  that a card was superseded: its source status must change. A board request
  never overrides a meeting or current work. Only a live input prompt does.
- **No longer confirmed** shows a previously reported blocking prompt after
  60 seconds without a resolution. It no longer counts or raises a hand.
  A matching `input.resolved` clears it, including timeouts and withdrawals.
- **Possible questions** shows an advisory when a Discord assistant reply
  ends in `?` after trimming trailing whitespace. The read-only `turn.reply_ready`
  observer examines the suffix locally; no reply, prompt or history is forwarded
  or logged. This is not delivery confirmation. A new model request for a
  different turn of that same session clears its hint, not proof of an answer.
  Only the newest hint and the oldest unresolved input per profile are surfaced.
  Notices are in memory, bounded to 24 hours and reset on collector restart.

To test, ask the agent to finish an ordinary Discord reply with a question
mark. Check for a separate hint, then start another turn in the same session.
For an actual blocking question ask the agent to use the
[Discord `clarify` tool](https://hermesagent.com/docs/user-guide/messaging/discord#interactive-prompts-clarify).
Check that it counts while fresh and clears on resolution. Reply in Discord,
not via the separate portal conversation.

## Task activity

Click a board card, even one without an assignee, to inspect its history.
The collector takes up to eight recent milestones from the last sixteen
matching [Kanban events](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py)
per card. Creation, assignment, progress, review, blocking, completion and
failures are recorded independently of an agent's other work. Short explicit
`heartbeat.note`, review/completion `summary` and block/change `reason` values
are subject to the same local filters as questions. Plain heartbeats are not
progress notes. Comments are indicated without their contents.

For live worker steps the [dispatcher](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db_dispatch.py)
sets `HERMES_KANBAN_DB`, `HERMES_KANBAN_TASK` and `HERMES_KANBAN_RUN_ID`.
Only an opaque local digest and profile are used to match these to a board
run. No association is guessed from a name or simultaneous activity.
The observer recognizes fixed command prefixes locally in
[`ToolStarted` and `ToolFinished`](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/developer-guide/plugins/sdk/hook-types.md).
For example, `git diff …` means arguments were omitted. Unknown commands
remain generic. `ok` describes the tool call, not the shell exit code.
No raw command, paths, tool output, private reasoning or environment values
are sent. A model request indicates a thinking phase, not what the agent
thought. Explicit progress notes are the only source of narrative progress.
The latest 16 observations per matched run are in memory (500 runs maximum);
they reset on collector restart. Board milestones survive in Hermes.

## Live meetings

Use **New Group Chat** in Hermes Desktop or the Hermes Webapp, connected to
the gateway that hosts the agents. Choose local profiles and address them in
that room, for example with `@all`. Test with a multi-turn discussion long
enough to see each participant join. Only profiles that actually take a turn
appear at the table. An invitation, a Discord channel message, `message_agent`,
a Kanban assignment and concurrent jobs do not establish meeting attendance.
No extra VM network access or new agent tools are required.

The collector checks the root `shared-state.db` and discovered profile `state.db`
files for Hermes hosted-room tables. `--check` prints the number of stores and
active local participants, never chat contents. Zero stores is normal before
the first hosted chat. Classic client-only rooms, remote peers and an inaccessible
or unsupported room store are not treated as local meetings.

Every second the collector checks active tasks against their room's local
membership. A current `running` turn supplies the initial observation.
`gateway.room.member_activity` supplies liveness for longer turns, coalesced
per attempt in five-second windows. The callback never reads `payload_view`.
Only opaque IDs, an execution generation and a timestamp cross the local socket.
The plugin does not inspect any messages or infer intent from their wording.
SQLite extracts only the target fields of task metadata, never the prompt.

Hermes can schedule members serially. A participant who just finished a turn
can remain seated while another turn in the **same room, thread and source
event** runs. Each participant's own evidence expires after 60 seconds. When
no fresh turn remains, the normal agent state takes over; human waits and
errors have priority. A quick exchange entirely between observations may
not be captured. The office receives only `meeting` and a generic discussion
caption, so it cannot distinguish separate simultaneous rooms.

Sources for v1.1.1: [Groups and group chats](https://hermesagent.com/docs/user-guide/bot-mode#groups-and-group-chats),
[observer hook](https://hermesagent.com/docs/user-guide/features/hooks#on_room_member_activity),
[SDK](https://hermesagent.com/docs/developer-guide/plugins/sdk/hooks#gateway-room-member_activity),
[task schema](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/gateway/hosted_room_driver.py)
and [membership checks](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/persistence/sqlite/gateway/hosted_rooms.py).

## Optional owner chat

This is an independent service, **off by default**, not a write mode for
the collector. It connects only to the configured portal via verified outbound
HTTPS and the default agent's [Hermes 1.1.1 API](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/features/api-server.md)
on loopback. It never opens an inbound port. The portal is trusted to issue
real instructions to this agent. Review its API permissions and unattended
approval policy first. Do **not** enable automatic approval for this integration.
The bridge neither requests approval overrides nor resolves approval prompts.
Discord remains separate and keeps working independently.

1. In Dockhand deploy the 0.0.12+ server and updated Compose definition with
   `OFFICE_MODE=live` and `CHAT_BRIDGE_TOKEN` set to a fourth independent
   `openssl rand -hex 32` value. Do not replace the collector token or app key.
2. Check that the default profile really is Henk. If his local API server is
   already enabled, reuse its API key and port. Otherwise edit `~/.hermes/.env`
   privately: set `API_SERVER_ENABLED=true`, `API_SERVER_HOST=127.0.0.1`,
   `API_SERVER_PORT=8642`, and `API_SERVER_KEY` to a **different** random
   value. Do not expose this key to Dockhand or the browser. No CORS or LAN
   listener is required. Only when the API configuration changed, wait for
   an idle gateway and run `hermes gateway restart` followed by
   `hermes gateway status`. Do not interrupt active jobs. For a custom port,
   add a `[chat]` section with `port = 8642` (replace the number) to the
   existing `~/.config/ai-agent-space/config.ini`.
3. After updating the collector, in the release's `collector/` directory run
   these commands as the Hermes user. The two hidden prompts request the
   **portal bridge token first**, then the **local API key**. The check
   queries `GET /v1/models` and checks portal authorization without taking
   any queued instruction.

   ```bash
   bash setup.sh chat &&
   (
     set -eu
     umask 077
     cd ~/.config/ai-agent-space
     read -rsp 'CHAT_BRIDGE_TOKEN: ' portal; echo
     read -rsp 'API_SERVER_KEY: ' api; echo
     printf '%s\n' "$portal" > chat-token
     printf '%s\n' "$api" > chat-api-key
     chmod 600 chat-token chat-api-key
   ) &&
   /usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
   systemctl --user enable --now ai-agent-space-chat.service &&
   systemctl --user is-active ai-agent-space-chat.service
   ```

4. Reopen the portal. Select **Chat with Henk** and send a harmless question,
   followed by a related one to verify continuity. If the service is offline,
   check `journalctl --user -u ai-agent-space-chat.service -n 20 --no-pager`.
   After updating keys or the bridge, repeat `bash setup.sh chat` and the
   check above, then `systemctl --user restart ai-agent-space-chat.service`
   when idle. To disable, `systemctl --user disable --now ai-agent-space-chat.service`,
   clear `CHAT_BRIDGE_TOKEN` in Dockhand and recreate the container. Rotate
   each token independently. Secure backups of the private files separately.

The bridge holds an outbound `POST /api/v1/chat/bridge` open for up to ten
seconds while idle. Allow at least 20 seconds of proxy read time. New work
wakes the pending request immediately. Older short-poll bridges still work.
Each instruction (up to 4,000 characters) is claimed once. One runs at a
time, with up to ten ordered follow-ups. Unclaimed work expires after 15
minutes, on a failed or uncertain predecessor, or on portal restart.
A random portal transcript ID (`X-Hermes-Session-Id`)
and message ID (`Idempotency-Key`) accompany `POST /v1/chat/completions`.
The agent is fixed: no arbitrary URL, profile selector or Discord transcript.
Only final assistant text (16,000 UTF-16 units maximum) and explicit attachments are returned, not
reasoning, tool traces or response bodies. Sensitive-looking replies are
masked or withheld; arbitrary secrets in free text cannot be reliably detected. Never
paste secrets. The portal encrypts the chat and retains exchanges for seven
days; Hermes has its own history policy. An interrupted bridge may leave
the outcome unknown after 11 minutes. Check with Henk before resubmitting:
only delivery of a result is retried, never execution of a command.

### Protected replies (0.0.23)

Deploy the 0.0.23 portal first. With an existing bridge, use the
[chat-only update commands below](#chat-attachments) from the 0.0.23 package
after draining the queue. There is no need to reinstall the 0.0.22 monitoring
collector, refresh plugins, restart Hermes or change credentials. If still on
an older collector, the [0.0.22 monitoring changes](#list-task-board-and-schedule-update-0022)
are independent of this chat update.

Before transmission, the bridge can remove complete single-line assignments
from a text-only reply, leaving a standalone `@space:redacted` line in a
`partial` report. The portal displays it as `[REDACTED]`. No original
value is sent for that line. Ambiguous boundaries, repeated values in visible
text, service keys, PEM blocks, sensitive answers with attachments or truncated
output, and answers without useful text stay `withheld` (status only).
Existing attachment checks still apply; files are not rewritten.

The retry control prepares a new draft, not a replay. It references the
original message time and requests a summary without tools or attachments.
Only an explicit send queues it in the same conversation. This is a request,
not a technical tool restriction. The bridge never retries model execution.

### Chat attachments

Start with the **0.0.15 or newer portal** and [proxy upload limits](../GUIDE.md#optional-chat-with-henk).
When upgrading from the 0.0.13 bridge, wait for an empty queue, then run
only the following from the new `collector` directory as the Hermes user:

```bash
bash setup.sh chat &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
systemctl --user restart ai-agent-space-chat.service &&
systemctl --user is-active ai-agent-space-chat.service
```

This replaces both the script and its user unit, not the monitoring plugin.
No new keys or gateway restart are needed for an already configured bridge.
The bridge advertises `files: true` when polling; until then use text only.
To roll back, drain the queue and repeat these commands from the previous
package before reverting the portal.

The unit creates a private `ai-agent-space-chat` runtime directory (0700).
Each turn gets separate `in` and `out` directories; incoming files use numbered
names. Images fitting the local request budget are also sent inline. Larger
images and documents require the agent's existing file tools and access to
these paths on the same VM. For a reply, ask Henk to place the intended files
in the turn's output directory. The bridge also recognises inline image replies.
It never follows paths in response text. Links, non-regular files and files
owned by another user are rejected. Temporary files are removed after the turn.
The service does not isolate processes running as the same Unix user.
Text filtering cannot reliably detect secrets in files, including screenshots
or compressed documents. Hermes, its tools and providers may retain copies.

## Session history (0.0.26)

These historical instructions are for a 0.0.26 checkout only. For today's
collector, see [Usage and account limits](#usage-and-account-limits).
Deploy the 0.0.26 portal **first** and refresh open clients. This package
includes the active session support from 0.0.24. The collector
uses the existing observer's opaque session reference for the selected live
turn, tool or input request. The reference expires with the observation;
it is not inferred from Kanban, the newest session, or a meeting. Only exact
profile, board and run matches supply a task label for a linked turn and an
optional terminal command prefix. No new plugin hooks or credentials are needed.

An accepted observer event with a session reference also emits a separate
`sessionStep` on its snapshot. A session's own tool or turn can be displayed
even while another session is waiting for input. The history is forward-only:
no messages, model reasoning, command arguments or tool results are read.
Only categories, timestamps, known result codes, available durations and
filtered labels are transmitted. Gaps are possible during downtime or when
Hermes provides no session reference. See the [contract](../EVENTS.md#read-only-session-history).

From the reviewed Windows checkout, substitute the existing SSH destination:

```powershell
git archive --format=tar.gz --prefix=ai-agent-space-0.0.26/ -o "$env:TEMP\ai-agent-space-collector-0.0.26.tar.gz" HEAD -- collector VERSION public/icon-192.png
scp "$env:TEMP\ai-agent-space-collector-0.0.26.tar.gz" hermes@ubuntu-vm:
ssh hermes@ubuntu-vm
```

On Ubuntu, as the existing service user, back up the private configuration
and state before updating:

```bash
cd ~ &&
tar -xzf ai-agent-space-collector-0.0.26.tar.gz &&
cd ~/ai-agent-space-0.0.26/collector &&
bash setup.sh update &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check &&
systemctl --user is-active ai-agent-space.service
```

From 0.0.23 or 0.0.24 this restarts only the running monitoring collector. Do not
restart the gateway or reinstall the chat bridge for this change. Wait for a
new observer signal after restart. For a downgrade, stop the new collector
before restoring a matching pre-update database, outbox and portal.

<a id="list-board-and-planning-update-0022"></a>

## List, Task board and Schedule update (0.0.22)

Deploy the matching **0.0.22+ portal first**, then update the collector.
The new optional fields are latest-session `usageSince`, total task
`elapsedSeconds` from `task_runs`, and opaque cron job IDs. Zero session tokens
are now reported instead of omitted. No prompt, run output or raw IDs are added.
The monitoring service remains read-only. Editing or deleting a scheduled job uses a
reviewed request through the already configured optional owner chat.

From the reviewed checkout in Windows PowerShell, replace `hermes@ubuntu-vm`
with your existing SSH destination. This transfers only the collector package:

```powershell
tar -czf "$env:TEMP\ai-agent-space-collector.tgz" collector
scp "$env:TEMP\ai-agent-space-collector.tgz" hermes@ubuntu-vm:ai-agent-space-collector.tgz
ssh hermes@ubuntu-vm
```

In that Ubuntu SSH session, as the existing Hermes service user:

```bash
mkdir -p "$HOME/ai-agent-space-update" &&
tar -xzf "$HOME/ai-agent-space-collector.tgz" -C "$HOME/ai-agent-space-update" &&
cd "$HOME/ai-agent-space-update/collector" &&
hermes plugins manifest ./ai-agent-space --check &&
hermes plugins validate ./ai-agent-space --require-sdk &&
bash setup.sh update &&
bash setup.sh refresh-plugins &&
/usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check &&
systemctl --user restart ai-agent-space.service &&
systemctl --user --no-pager status ai-agent-space.service
```

Only when the gateway can safely be restarted (no active work):

```bash
hermes gateway restart &&
hermes gateway status
journalctl --user -u ai-agent-space.service -n 30 --no-pager
```

No chat-bridge code or credentials change in this update. An already configured
bridge does not need reinstalling. If chat is disabled, use the
[optional owner chat setup](#optional-owner-chat) before using actions in **Schedule**.
The total time sums all recorded attempts, including retries, and excludes
between-attempt waiting. Missing or inconsistent run metadata stays unknown.

## Update, rotate, stop or remove

- **Update:** back up the private config and state folders. From this checkout
  run `git pull --ff-only`, review changes, then `bash setup.sh update`.
  Existing configuration, credentials and spool remain in place. For a
  transferred archive instead of a Git checkout, extract the new package
  and use the same commands below from its `collector/` directory. The
  update restarts only an already-running collector. `refresh-plugins` copies
  the observer only into previously managed directories and does not enable
  plugins. For a custom root append the absolute Hermes root as its argument.
  Restart the gateway only when it is safe to interrupt work; reload other
  active clients separately.

  ```bash
  hermes plugins manifest ./ai-agent-space --check &&
  hermes plugins validate ./ai-agent-space --require-sdk &&
  bash setup.sh update &&
  bash setup.sh refresh-plugins &&
  /usr/bin/python3 -B ~/.local/lib/ai-agent-space/collector.py --check
  ```

  ```bash
  hermes gateway restart
  ```
  For an **already enabled** chat bridge, when no portal turn is running:
  ```bash
  bash setup.sh chat &&
  /usr/bin/python3 -B ~/.local/lib/ai-agent-space/chat_bridge.py --check &&
  systemctl --user restart ai-agent-space-chat.service &&
  systemctl --user is-active ai-agent-space-chat.service
  ```
- **Rotate:** replace `COLLECTOR_TOKEN` in Dockhand, redeploy, repeat the
  hidden token prompt and `--check`, then `systemctl --user restart ai-agent-space`.
  Keep the source ID stable. A spool cannot be replayed under a different
  source. Stop and archive the old spool before intentionally changing sources.
- **Stop:** `systemctl --user stop ai-agent-space`. The SDK observer drops
  datagrams rather than waiting. After 60 seconds the app marks the connection
  lost. Start again with `systemctl --user start ai-agent-space`.
- **Remove:** for each installed profile run
  `hermes -p NAME plugins disable ai-agent-space` and then
  `hermes -p NAME plugins remove ai-agent-space`. Reload active clients.
  Run `bash setup.sh remove` as the same user. Revoke the old token on Unraid.
  This deliberately leaves `~/.config/ai-agent-space` (including the token)
  and `~/.local/state/ai-agent-space` for recovery. After verifying that no
  pending data is needed, remove those two application folders yourself.
  Do not delete Hermes files or disable lingering for unrelated services.
- **Restore:** stop the collector, restore both private directories from a
  consistent stopped backup, check ownership (directories 0700, token 0600),
  run `bash setup.sh install`, `--check` as above and start again. Do not
  run two collectors against one source. Restore the Unraid database separately.

## Signals and limitations

The service reads at 15-second intervals, with immediate processing of SDK
notifications. The private socket is `~/.local/state/ai-agent-space/observer.sock`.
It is only available to the same Unix user. There is no listener on the LAN.

| Source | Mapping |
|---|---|
| [Profiles](https://hermesagent.com/docs/user-guide/profiles) | Default home and `profiles/<id>` with an identity file; `profile.yaml` display name or alias. No hardcoded roster. Presence of `.env` can identify a profile; its contents are never read. |
| [Observer hooks](https://hermesagent.com/docs/developer-guide/observer-hooks) and [SDK targets](https://hermesagent.com/docs/developer-guide/plugins/sdk/hooks) | `model.request.started` → thinking, `.finished` → working, `.failed` → unknown pending a final result; `tool.started`/`finished` track known terminal, file, browser and GitHub families. Unknown tool names are not exported. Only `turn.end` with `failed` confirms a turn failure. A completed observed turn without other work is momentarily idle. No directive hooks, no reply manipulation. |
| [Human input and subagents](https://hermesagent.com/docs/user-guide/features/hooks) | `input.requested`/`resolved` pair by request ID. Approval and sudo rank ahead of clarification; this is a display rule, not a Hermes urgency field. `subagent.started`/`stopped` pair by child session where available. Waits and visitors expire without evidence. |
| [Session storage](https://hermesagent.com/docs/developer-guide/session-storage) | Up to eight recent sessions by `started_at`, with filtered model and reported input + output tokens (including zero) per session. Top-level usage remains for the newest session. No message table, daily total or subscription cost. |
| [Cron](https://hermesagent.com/docs/developer-guide/cron-internals) | Up to twelve enabled jobs with a dated `next_run_at`. `ok` is confirmed success, `error`, `blocked_config` and `delivery_failed` indicate problems; pending delivery is unknown. |
| [Kanban](https://hermesagent.com/docs/user-guide/features/kanban) and [1.1.1 schema](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/hermes_cli/kanban_db.py) | Up to 500 cards, with running and blocked cards first. Recent `assigned` plus a confirmed change between known owners shows a handoff. A current `blocked` row with `needs_input` confirms a human request regardless of when it started. Distinct `completed` and `gave_up` events count since Amsterdam midnight. Running requires a fresh start/worker heartbeat; ambiguous totals are unknown. A card is not a Discord prompt. |

An inactive profile, a silent gateway or a missed notification is **not** an
offline signal. The collector never synthesizes `offline`. Re-reading files
does not renew a worker's last observation. A reachable collector without
readable profile inventory sends `observing: false`. There is no guarantee of
catching a very short handoff or a hook missed while the service was down.
Transient plugin state starts unknown after restart. Jobs and recent sessions
are metadata, not evidence of active work.

Only one Hermes root and one board are supported per deployment. Multiple
independent collectors require server-side source isolation and separate
credentials. Other tools can implement the [same event contract](../EVENTS.md)
without depending on Hermes.

## Privacy and failure handling

The plugin transmits only fixed classifications and opaque correlation IDs over
the local socket. Metadata filtering runs **before** durable queuing. No raw
messages, prompts, command arguments, file contents, tool outputs, request
bodies, environment values or exception strings are exported. Titles, names
and models are limited to short printable labels. Credential-like text, URLs,
assignments, multi-line text, long opaque values and prompt-derived cron
labels are replaced or omitted, never partially masked. Do not use secrets
as free-form titles: an arbitrary short secret is indistinguishable from a name.

The SQLite queue under `~/.local/state/ai-agent-space` holds at most 10 MiB of
serialized payloads plus database/index/journal overhead. FIFO data batches
retry after 1–60 seconds with exponential backoff and jitter. A 204 commits
the acknowledgement. Lost acknowledgements replay the original IDs; the
server deduplicates them. Overflow drops the oldest queued samples and logs
the count. A fresh heartbeat bypasses a backlog every 15 seconds. Server
responses cannot execute commands. No token, payload or response body is logged.

For 401 check the matching token, for 302 the proxy login exception, for 400
the source ID, schema and clock, and for 409 switch Dockhand from demo to live.
Check certificate names and trust for TLS errors. The service does not follow
redirects or disable verification. For missing metadata check the journal for
locked databases, file permissions or an incompatible schema. Do not make
Hermes files writable to solve an observation problem.

Maintainers: on Linux with Node 24, `npm ci`, Python, PyYAML and OpenSSL,
run `python3 collector/test_collector.py -v` from the repository root.
