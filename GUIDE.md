# AI Agent Space guide

[English](GUIDE.md) · [Nederlands](GUIDE.nl.md)

[Overview and quick start](README.md) · [Release notes](CHANGELOG.md) · [Ubuntu collector](collector/README.md)

Start with [Unraid and Dockhand](#unraid-and-dockhand) for a hosted installation,
or [local design preview](#local-design-preview) for a simulator without real data.
The monitor is read-only. [Owner chat](#optional-chat-with-henk) is a separate,
optional channel that can send instructions to the default agent.

Choose **English** or **Nederlands** at sign-in or under **Account → Language**
(**Account → Taal** in Dutch). **Automatic (browser)** follows your browser's language
preferences and falls back to English. A manual choice is saved in that browser only.

| I want to… | Go to |
|---|---|
| Find a blocked task or inspect a session | [List, Activity, Task board and Schedule](#list-activity-task-board-and-schedule) |
| Compare token totals and check subscription limits | [Usage](#usage) |
| Set up Hermes or connect an existing VM | [Ubuntu walkthrough](#set-up-hermes-on-ubuntu) · [Existing installation](#connect-an-existing-installation) |
| Talk to the coordinator through Discord | [Text and voice](#discord-text-and-voice-optional) |
| Set up HTTPS, live updates or Authentik | [Proxy](#nginx-proxy-manager-and-isolated-network) · [Access policy](#access-policy) |
| Assign seats, choose a project manager or add a logo | [Office settings](#office-settings) · [Project tables](#project-and-specialist-tables) |
| Connect the knowledge base or message the coordinator | [Wiki](#wiki) · [Owner chat](#optional-chat-with-henk) |
| Install the app or receive alerts | [Installation and notifications](#install-the-app-and-enable-notifications) |
| Update, move or recover an installation | [Backups and recovery](#upgrade-backup-migration-and-recovery) |
| Check an empty office or missing activity | [Safe diagnostics](#troubleshooting-without-sharing-private-data) |
| Develop or contribute | [Architecture](#architecture) · [Checks and release boundaries](#checks-and-release-boundaries) |

<a id="list-activity-board-and-planning"></a>

## List, Activity, Task board and Schedule

In **List**, toggle **Group by role** to group agents by their displayed
role, including manual overrides. Each time grouping is enabled, all roles
start collapsed with their agent counts visible. Expand roles independently;
selecting a request opens the corresponding group and agent card.
Select a card to expand its current work,
activity, assigned tasks, recent sessions, requests, last error and schedule
in place. Select it again or press Escape to collapse. The office keeps its
overlay. **Active session** requires fresh observer evidence; **Latest session**
is historical, not proof of current work. Start time, model and token count
refer to the indicated session, not the subscription period.

In the list or office inspector, expand an entry under **Recent sessions**.
The read-only log follows that agent and session, even if the agent starts
another turn elsewhere. It shows up to 200 observed steps, newest first.
This is not a conversation transcript. Missing observations are not recovered
from Hermes. With a 0.0.24 collector only retained session-linked status
changes can be shown. No approval, execution or messaging action is provided.

**Activity** combines role, agent, status and text filters. Rows use the
task and session observed at that transition, not the agent's current task.
They can include a safe command label, a blocking question, an error or a
handoff target. Unknown information is not reconstructed from later work.

**Task board** combines agent and group/role filters. Cards and task details show
total execution time across attempts as `hh:mm`, excluding waiting gaps.
Unavailable metrics appear as a dash, never an invented zero.
Select a card to expand individual steps or all steps. A fresh completed task
with a reported completion summary offers **Copy** for that summary only.
On wider screens you can search and switch tasks within the current filters.
Close the details with **Escape** to return to the board.

**Schedule** offers **Edit job** and **Delete job** through the optional
live chat with Henk. Describe the change or review the deletion, select
**Review in chat**, then explicitly send the draft. Existing chat drafts
are never overwritten. Henk must resolve the exact profile/job reference against
the current schedule and perform the operation using his existing permissions.
An answer is not proof of a schedule change: only a new collector observation
updates the schedule cards. These controls are unavailable in demo mode or
without owner chat; older collectors without job IDs need an update.

Deploy the **0.0.26+ app before the 0.0.26 monitoring collector**: earlier
strict servers may reject the new optional fields. Collectors before 0.0.24
cannot identify the active session. Version 0.0.26 adds individual steps.
No collector update is required for the project tables. See the
[Windows/Ubuntu update commands](collector/README.md#session-history-0026).

## Usage

In **Office**, the meters below **Team** show the percentage used for Claude
and GPT. Switch between **5 hours** and **Weekly**. Use **Subscription meters**
in the camera controls to hide or show them. Your browser remembers both
preferences. Select a meter to see reset times in **Usage**. A dash means
there is no reading for that window.

Open **Usage** to compare **Today**, **7 days**, **30 days** or **All time**.
The period covers retained sessions **started** on those Amsterdam calendar
days, including today. A session crossing midnight stays with its start day.
Counts are input plus output, not estimated costs. The collector reads beyond
the eight recent sessions in an agent card. An unreadable profile is shown
as a dash and excluded from the partial total; a measured zero is shown as 0.

**By agent** opens the agent details when you select a name. **By project**
uses current project table membership, not inferred task ownership. Moving
an agent also moves their earlier counts. Specialists without a project and
agents at individual desks are grouped under **No project**.

Claude and GPT totals may include API usage. Only explicitly identified
subscription tokens are shown as a subset. A missing subset is unknown.
**Subscriptions** uses the default profile's account reports instead.
Session and weekly limits can overlap, include usage outside this installation
and reset independently. They do not change with the token period. A percentage
cannot reliably be divided among agents. Readings older than a minute are
marked stale and disappear after 15 minutes or at their reset, whichever comes
first. Unsupported limits are never estimated. See [collector setup](collector/README.md#usage-and-account-limits).

## Set up Hermes on Ubuntu

**Already using Hermes?** Skip installation and profile creation. Go to
[Connect an existing installation](#connect-an-existing-installation).
**Just exploring?** Use the [simulator](#local-design-preview). It needs
neither a VM nor a model subscription.

These instructions use the [Hermes Agent 1.1.1 release](https://github.com/NousResearch/hermes-agent/releases/tag/v1.1.1)
as the integration reference. The Hermes version and the AI Agent Space
version are independent. Do not downgrade an existing installation to follow
this guide. On another release, check its CLI help and validate the plugin
before enabling it.

| Location | Responsibility | Keep here |
|---|---|---|
| Ubuntu VM | Hermes runs the agents. Its gateway handles Discord if enabled. | Model sign-in, bot credentials, profiles, sessions and board |
| Same VM, same unprivileged user | The observer sends local signals to the collector. The collector sends filtered events to the portal. | Collector configuration, private token file and queue |
| Docker host | AI Agent Space serves the office and stores observations in SQLite. | Portal configuration, matching collector token, encryption key and persistent data |

The monitoring connection goes **from the VM to the portal**. Do not
publish a Hermes port, mount the Hermes home in Docker or copy provider
credentials to the portal. The VM also needs access to installation sources
and any external services you choose, such as a model provider or Discord.

### Install and test Hermes

Use Ubuntu 22.04 or newer with a normal user home, local persistent storage
and a systemd user session. Sign in as the account that will run Hermes.
Use administrator privileges only for host packages and, if needed, lingering.
Check free space and inodes before downloading tools or speech models.

```bash
df -h "$HOME"
df -i "$HOME"
sudo apt-get update
sudo apt-get install -y ca-certificates curl git less python3 python3-yaml tzdata
```

For a **new VM**, the following downloads the official installer for the
reference release to a temporary file. Compare the revision with the
[release source](https://github.com/NousResearch/hermes-agent/tree/v1.1.1)
and review the [installer](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/scripts/install.sh)
before running it. The commit ID below is a public Git revision, not a key.

```bash
revision=4f19896848cf7d09d934ec99c12f1c2e6c7de6ec
installer="$(mktemp)" &&
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  "https://raw.githubusercontent.com/NousResearch/hermes-agent/$revision/scripts/install.sh" \
  --output "$installer" &&
less "$installer"
```

After reviewing the file, in the same Bash session:

```bash
bash "$installer" --commit "$revision" --non-interactive &&
rm -- "$installer"
```

Open a new login shell. Use the installed `hermes` command, not a path
inside its Python environment. To install another supported version, follow
the [upstream installation guide](https://hermesagent.com/docs/getting-started/installation)
instead. Its default installer tracks the latest stable release.

```bash
hermes --version
hermes setup
hermes doctor
hermes -p default chat
```

In setup, choose a provider you have access to and a model that supports
the work you intend to do. Complete sign-in privately on the VM. Use
`hermes model` to revisit the provider and `hermes tools` to review which
tools the agent may use. Resolve relevant errors from `hermes doctor` locally.
In chat, ask for a one-line greeting without tools. Check that you get an
answer before configuring Discord or monitoring. Exit the chat to continue.

### Create profiles for an office

The default profile lives in `~/.hermes`. Named profiles live under
`~/.hermes/profiles/`. Use `hermes profile list` to find the canonical
names. A profile is a persistent agent. A temporary subagent appears as a
visitor, not as a new permanent colleague.

For example, to create a project manager on a **fresh** installation:

```bash
hermes profile create pjm-atlas --no-credentials
hermes -p pjm-atlas setup
hermes -p pjm-atlas doctor
hermes profile list
```

The example deliberately avoids copying the current profile's keys,
logins and model. Configure the new agent's provider, review its tools and
describe its responsibilities in `~/.hermes/profiles/pjm-atlas/SOUL.md`.
For example, ask it to track milestones and escalate blockers, not to
deploy changes. Instructions alone are not an access control: constrain
actual tool and workspace access separately. Profiles under one Unix
account are not a security boundary.

Repeat only for roles you need, such as `atlas-coder`, `atlas-reviewer`
or `writer`. You do not need one Discord bot or gateway per desk. The
[profile guide for 1.1.1](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/profiles.md)
explains which settings profiles normally inherit.

If you use [Hermes Kanban](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/features/kanban.md),
the default shared board is `~/.hermes/kanban.db`. Use `hermes kanban boards list`
to identify a named board. The collector reads **one** board; set `kanban`
in its `[collector]` section to the absolute path of that board's `kanban.db`
if it is not the default. A project table neither creates a board nor routes
work to an agent.

### Discord text and voice (optional)

Skip this section for CLI-only monitoring. For an existing working bot,
do not reset its token or install a second gateway.

1. Create a bot in the [Discord Developer Portal](https://discord.com/developers/applications).
   Under **Bot → Privileged Gateway Intents**, enable **Server Members Intent**
   and **Message Content Intent**. Keep the bot token private.
2. As the Hermes user, run `hermes -p default gateway setup` and choose
   **Discord**. Enter the token only in the wizard. Restrict access to your
   Discord user ID using the owner allowlist. Review the invitation and
   grant access only to the channels and capabilities you need. Do not
   enable unrestricted access.
3. On a host without a gateway service, install the user service once.
   Enable lingering if it must run after logout. Start it if it is not
   already running, then check its status:

   ```bash
   sudo loginctl enable-linger "$(id -un)"
   hermes gateway install
   hermes gateway start
   hermes gateway status
   ```

4. Send a harmless direct message or mention the bot in a permitted server
   channel. Confirm a reply in Discord before testing the office.
5. **Voice messages:** configure speech-to-text in Hermes, then send a
   short voice note. For spoken replies, run `hermes setup tts` on the VM
   and use `/voice tts` in Discord.
6. **Live voice channels:** follow the voice guide below for the additional
   intents, audio dependencies and Connect and Speak permissions. Hermes
   can post transcripts in the text channel where you issue `/voice join`.
   Use a private text channel and a private voice channel, inform participants
   and check which provider processes audio first. Use `/voice status` to
   verify the connection and `/voice leave` to disconnect.

See the versioned [Discord setup](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/user-guide/messaging/discord.md)
and [voice guide](https://github.com/NousResearch/hermes-agent/blob/v1.1.1/apps/docs/content/en/guides/use-voice-mode-with-hermes.md).
The collector does not send recordings or transcripts to AI Agent Space.
A Discord conversation is not evidence of a meeting. For attendance, see
[Hermes hosted Group Chat](collector/README.md#live-meetings).

### Connect an existing installation

1. Deploy the [portal](#unraid-and-dockhand) first. Set `OFFICE_MODE=live`,
   configure the [HTTPS proxy](#nginx-proxy-manager-and-isolated-network)
   and sign in. The portal's `SOURCE_ID` and the collector's `source_id`
   must agree. Use a dedicated `COLLECTOR_TOKEN`, never a Discord,
   model provider or portal login credential.
2. On the VM, use the same Unix account as Hermes. Run `hermes --version`
   and `hermes profile list` locally. Check that `hermes_home` points to
   the root containing the profiles, not to a single named profile.
3. **New collector:** follow [Install and verify](collector/README.md#install-and-verify)
   for the private token prompt, systemd service and SDK plugin validation.
   **Already connected:** do not reinstall. A working 0.0.26 collector
   supports the 0.0.29 office. For older versions, see the [update steps](collector/README.md#update-rotate-stop-or-remove).
4. Optionally edit the existing sections of `~/.config/ai-agent-space/config.ini`
   to set display names and roles. Do not replace the `[collector]` section.
   These are example labels, not required profiles:

   ```ini
   [names]
   default = Henk

   [roles]
   default = Coördinator
   pjm-atlas = Projectmanager
   atlas-coder = Ontwikkelaar
   atlas-reviewer = Reviewer
   ```

   Restart only the collector after changing this file:
   `systemctl --user restart ai-agent-space.service`. The **Henk** label in
   portal chat refers to the default agent. Changing a label does not
   redirect chat or give an agent new permissions.
5. A discovered profile gets a desk automatically, but live tools and
   requests require the observer. For a **new** profile, run the following
   from the reviewed repository's `collector/` directory, substituting
   its canonical name:

   ```bash
   bash setup.sh plugin pjm-atlas &&
   hermes -p pjm-atlas plugins enable ai-agent-space
   ```

   Review any permission prompt. Reload active clients. If a gateway is
   running, wait until it is safe to interrupt work before using
   `hermes gateway restart` and `hermes gateway status`.
6. Open **Account → Office layout → Project tables**, create `Atlas` and
   filter by `atlas-`. Select the members, choose the PjM and save. The
   filter also recognises `pjm-atlas`; a display alias can hide the prefix.
   Use **All prefixes** to find an agent by display name instead.

### Verify the first live observation

On the VM, run:

```bash
/usr/bin/python3 -B "$HOME/.local/lib/ai-agent-space/collector.py" --check &&
systemctl --user is-active ai-agent-space.service
```

Expect at least one discovered profile, a successful HTTPS token check
and `active`. The check submits an empty batch; it does **not** prove
that live events are accepted. Open **Office** or **List** and confirm
there is no **DEMO** label. Send a harmless request to an observed profile
via the CLI or Discord. Check **Activity** and **Recent sessions** for
a new observation from that profile. A short turn may finish before its
animation is visible. No Hermes API server is needed for this check.

### Troubleshooting without sharing private data

| Symptom | Check locally |
|---|---|
| No profiles discovered | Confirm the service user, root directory and `hermes profile list`. A bare directory is not an agent. |
| Token accepted but no live desks | Check `OFFICE_MODE`, the source ID on both sides and the running collector. A healthy `/healthz` checks the portal database, not ingestion. |
| Desk exists but tools never appear | Verify observer activation for that specific profile. Reload the client or gateway when idle. An old observation is not an offline signal. |
| No meeting participants | Zero hosted stores is normal before the first hosted Group Chat. Discord, task delegation and project membership do not count. |
| Some task times are missing | Unconfirmed timings are skipped. Verify the board selection and available run records; missing time is not zero. |
| Installation or queue writes fail | Check disk space and inodes on the filesystem holding the user home. Do not delete Hermes state to free space. |

For a public issue, share only the software versions, which step failed,
the expected result and a redacted description. Reproduce with DEMO if
possible. Do not paste configuration, terminal dumps, logs, profile or
channel IDs, private addresses, prompts, login URLs, tokens or screenshots
of live data. Revoke and replace any credential accidentally disclosed.

## Unraid and Dockhand

1. Create a dedicated folder on the Unraid pool or array, for example
   `/mnt/user/appdata/ai-agent-space-beta`. Give the container UID/GID write
   access (default `99:100`). Do not use `./data`, `/appdata`, `/tmp` or `/data`
   as a host location. Avoid network filesystems. The directory must already exist.
2. In Dockhand create a stack with [docker-compose.yml](docker-compose.yml)
   and copy [.env.example](.env.example) into its environment editor. Use
   `DATA_PATH=/mnt/user/appdata/ai-agent-space-beta` for this example. This is
   the **Docker host** path, not a path inside Dockhand. The only bind mount
   maps that folder to `/data`; SQLite stores `space.sqlite` and journal files
   there. Container replacement does not delete them. No named volumes.
3. Select `AI_AGENT_SPACE_TAG=beta` for the integration build. Use a different
   folder for stable once published. Configure a GHCR registry credential
   with package read access in Dockhand if the package is private. Never put
   registry credentials into the Compose file.
4. Set `PUBLIC_ORIGIN` to the exact browser origin, e.g. `https://agents.example.org`
   without a trailing slash. Set `WEB_PORT` to a free host port. Generate three
   independent values with `openssl rand -hex 32` for `APP_KEY`, `SETUP_KEY`
   and `COLLECTOR_TOKEN`. Keep them out of git. Back up `APP_KEY` separately:
   changing it breaks access to existing encrypted TOTP factors, chat history and push keys.
5. Choose `OFFICE_MODE=demo` for a logged-in visual trial, or `live` to start
   with an empty office until a collector connects. `SOURCE_ID` identifies the
   only permitted source. Demo mode refuses nonempty ingestion batches.
6. Deploy in Dockhand, configure the proxy below and open the public origin.
   Enter `SETUP_KEY` once and finish one sign-in method. Clear `SETUP_KEY`
   in Dockhand and redeploy. Add an independent recovery method under Account.

For a local Docker build before publication, run `docker build -t
ghcr.io/flux76hq/ai-agent-space:local .` and use `AI_AGENT_SPACE_TAG=local`
with `docker compose up -d --pull never`. Use `docker compose down` to stop.
On the Docker host `curl -i http://127.0.0.1:3080/healthz` returns 204 with no
application data (substitute the configured port). Only the login shell,
public assets, authentication handshake and this health probe are public.
`/api/version` and the live feed require an owner session.

### Nginx Proxy Manager and isolated network

| Source | Destination | TCP | Purpose |
|---|---|---|---|
| Hermes VM | Proxy only | 443 outbound | Verified HTTPS event delivery and optional chat polling; no inbound VM rule |
| Browser | Proxy | 443 | HTTPS and SSE |
| Proxy | Unraid | `WEB_PORT` | HTTP on an isolated trusted link; restrict access to the proxy |
| Browser and app | Authentik | 443 outbound | OIDC, when enabled |

Set a valid certificate, force HTTPS, preserve `Host` and `Authorization`,
and disable caching. The app handles login. If forward auth is also configured,
exclude **only exact POST `/api/v1/events`** from browser auth for monitoring. This endpoint
always requires `Authorization: Bearer <COLLECTOR_TOKEN>`, even with a valid
session. Keep tokens and callback query strings out of proxy logs. For the
authenticated `/api/v1/live` location use HTTP/1.1, `proxy_buffering off;`,
`proxy_cache off;`, `gzip off;` and `proxy_read_timeout 90s;`. The stream
sends keepalives every 15 seconds. No WebSocket upgrade or shared network,
filesystem or database with the VM is needed.

Before installing the collector, set `SPACE_URL` on the VM to the HTTPS origin.
An anonymous probe should return **401**, not a redirect or success:

```sh
curl --proto '=https' --connect-timeout 5 --max-time 10 -sS -o /dev/null \
  -w 'HTTP %{http_code}\n' -H 'Content-Type: application/json' -d '[]' \
  "${SPACE_URL%/}/api/v1/events"
```

An authenticated empty batch returns 204 without writing. Accept up to 100
events / 524,288 bytes per POST. To rotate, replace the collector token in
Dockhand, recreate the container and update the collector; the old token
stops working. The server never calls Hermes.

### Access policy

One owner, no registration, invitations, agent management controls or email matching.
All three methods use an eight-hour browser session. The installed standalone
PWA signs in separately and gets 14 days from sign-in or the last time it was
opened or brought to the foreground. Polling does not renew it. Standalone mode
is reported by the client, not proof of installation. Both sessions are opaque
and in memory: a server restart requires sign-in again. Logout ends the current
mode's session. Renewal does not count as fresh authentication.
Enrollment and credential changes require a five-minute setup grant
or recent authentication. Password sign-in always requires a second factor.
The server uses Argon2, encrypted TOTP and one-time confirmation; no recovery
codes. The owner can disable password login only with a registered passkey or
linked configured OIDC identity. Test that alternative first.

For Authentik, set `OIDC_ISSUER` to the exact discovery issuer (including its
trailing slash if present), `OIDC_CLIENT_ID` and `OIDC_CLIENT_SECRET` together.
Use a confidential client with code flow, PKCE, a signing key and exact redirect
`<PUBLIC_ORIGIN>/auth/callback`. The validated issuer and subject, not email,
identify the owner. Only the initial setup grant or recently signed-in owner
can link an identity. Configure provider MFA in Authentik. Empty all three
settings to disable OIDC; changes take effect on container replacement.

### Office settings

Under **Account**, open **Roles & appearance** to preview an outfit, change a role's
colours, accessories, department and desk, or add a custom role. **Per agent**
overrides the role, seniority or design for one profile. Clear the personal
outfit checkbox to inherit role changes again. **Office layout** groups
unassigned seats by department and role; fixed desks take priority. If a
fixed desk falls outside a smaller roster, the agent gets a temporary seat.
The owner saves these settings in SQLite, separately for each source and
demo/live mode. They do not change agent permissions or Hermes profiles.
**About this app** shows the version, channel, CI build revision when available,
release notes, privacy information and component credits.

#### Project and specialist tables

In **Account → Office layout → Project tables**, enter a project name and
press **+**. Choose **8, 12 or 16** seats under **Table size**. Existing
tables keep eight seats by default. The optional project manager occupies
one seat. A smaller size is unavailable while it would displace members,
including profiles currently missing from the feed. Choose a logo and save.
The banner above the round table displays the project and manager; zoom in
for full labels. Select Security or Documentation to set a team logo.
PNG, JPEG and WebP images
up to 5 MiB are resized locally to a small PNG before saving in the same
owner-only settings. Without a logo the banner uses the first two characters.
No remote image URLs are loaded. The wardrobe POST accepts at most 2 MiB;
allow at least that much at the proxy for installations with many logos.

In **Table members**, search by name, role or assigned project. **Project prefix**
defaults to the table name; set an abbreviation such as `dv-` if needed.
Combine the prefix filter with **Not at this table** to find potential
members, or **No project** for agents still available. Matching uses the
visible name or role, ignores case and accents, and recognizes separated
names such as `dv-coder`, `DV_reviewer` and `pjm-dv`. An alias can hide a
prefix; the browser cannot recover it from an opaque ID. A match never
assigns a seat. The project beside a role reflects the actual assignment,
not a naming convention, and role grouping stays independent of projects.

**Workstations** moves an agent between projects or back home. Each agent has
one project seat at most. A project assignment takes precedence over a saved
desk, which takes precedence over an automatic specialist seat. Unpinned
security reviewers and writers have separate home tables, adding another
table for every eight specialists. Other agents keep their individual desks.
Moving a manager out clears the designation. Removing a table returns its
members home without deleting agents or altering their roles. The assignment
is a home location, not evidence of work, attendance or a meeting: breaks,
handoffs, meetings and offline states retain their normal behaviour.

The 3D floor expands in both directions for larger teams. A connecting
hallway leads to a separate wing with meeting rooms and lounges. Agents
use the corridor and doorways during observed meetings and breaks; their
usual seats stay reserved. In demo mode choose **Simulation → 40 agents**
to try the layout with a larger roster without connecting a collector.

**Example:** keep the default agent as the cross-project coordinator and use
a separate `pjm-<project>` profile for each project's planning, milestones,
dependencies and escalations. Assign `pjm-atlas` to Atlas and `pjm-nova` to Nova. Give each
only the context and access appropriate to that project. Shared specialists
remain independent. After the collector discovers a profile, assign it to
the matching table and select it as **Project manager (PjM)**. Selecting a
manager is a display setting; the portal never creates profiles or grants access.

On desktop the office spans the full workspace behind **Needs you**
and **Team**. The panels stay clickable and the space below them remains
available for camera gestures. Drag with one finger to rotate the office.
Pinch around the midpoint of two fingers or use the wheel or trackpad over
the office. Only the 3D camera zooms,
without preset limits; navigation, dialogs and panels stay at their original
size and position. The overview's orientation, target and relative zoom survive
navigation and temporary agent close-ups. Only the camera coordinates and zoom
are saved in session storage for reloads in the same tab. **Whole office**
clears the manual view and restores the initial framing.

### Wiki

The optional reader uses **one GitHub.com repository of your choice**. Keep
`agent-wiki/home.md` and its related pages and images on the `main` branch.
Configure the following in your private environment or stack editor:

- `WIKI_GITHUB_REPOSITORY`: `owner/repository`, for example `example/guide`. Do not enter a URL or a branch.
- `WIKI_GITHUB_TOKEN`: a fine-grained token limited to **Contents: read-only** on that repository only. Never put the token in the repository name or URL.
- `WIKI_JS_ORIGIN`: optional HTTPS origin, for example `https://wiki.example.org`, without a path or trailing slash. This only maps links in chat; the server does not send the token to Wiki.js.

**Upgrading from 0.0.30 or earlier:** update the Compose definition as well
as the environment, add the repository name alongside your existing token
and recreate the container. With either setting missing, the wiki stays
disabled and the rest of the portal keeps working. Leave both blank to opt out.
Open **Wiki** and confirm that the expected home page appears.

Only the signed-in owner receives the link settings and can read `/api/v1/wiki`.
The server checks `main` when opening or refreshing
a page and caches a revision in memory. It downloads one ZIP per revision, keeps
Markdown and images under `agent-wiki/` only (64 MiB combined), and writes nothing
to disk. Allow outbound HTTPS to api.github.com and codeload.github.com.

Open **Wiki** or `/#wiki/home.md` and search titles, paths, descriptions and full
Markdown text. All search words must match, in any order and regardless of case.
Search uses the in-memory snapshot without calling GitHub. Use **Refresh**
after a merge. Reading does not require chat. With live owner chat enabled,
**Ask Henk for a change** prepares a draft with the document, revision,
optional section and request. Review it in chat before sending. Henk is asked to
check the current document, involve `writer` and return a PR link to the owner.
That handoff requires the agents to be configured separately; the portal cannot
create or merge wiki changes.

### Optional chat with Henk

The default deployment remains read-only. To enable **Chat with Henk** alongside
Discord, use the [separate bridge instructions](collector/README.md#optional-owner-chat).
Only enable it if the portal and its operator are trusted to send instructions
to your default agent. The normal Hermes API tool and approval policies apply;
these can differ from Discord. There is no approval, start, stop or direct
board mutation endpoint. This is not a way to answer a pending Discord prompt.

Set `CHAT_BRIDGE_TOKEN` only in live mode, using a new `openssl rand -hex 32`
value. Keep `API_SERVER_KEY` solely on the VM. Update the Compose definition
as well as Dockhand's environment. If using proxy-level login, exempt only
exact `POST /api/v1/chat/bridge` in addition to the ingestion exception.
The two endpoints require different bearer tokens. Never exempt `/api/v1/chat`
from owner authentication. Do not log request/response bodies.

The browser reads and posts text and optional attachments at `/api/v1/chat` with an owner session.
Send with Enter (Shift+Enter inserts a line break) or the send button.
Plain HTTP(S) URLs and Markdown links open in a new tab. Links to articles in
the configured GitHub repository or Wiki.js origin, `#wiki/` or `agent-wiki/` open in the
portal's Wiki tab instead, showing the current version. Chat HTML remains text.

With the 0.0.23 bridge, a reply can show **[REDACTED]** in place of a
complete sensitive configuration line. Ambiguous cases remain blocked. For
either outcome, **Request a safe reply** prepares a text-only request
for a safe summary. Review it and choose **Send**. It does not copy the
original command, files or hidden content, or replace an existing draft.
The same option works for earlier blocked replies, but it cannot recover
the original text. Henk must still have enough context in the conversation.
The request asks Henk not to use tools or repeat the work; it does not change
Hermes permissions.

Drop files anywhere in the open chat, paste a screenshot or use the paperclip.
Remove pending files before sending; sending without a caption is supported.
Both directions allow **8 files, 20 MiB total per message**: PNG, JPEG, WebP,
GIF, PDF, DOCX, XLSX, PPTX and UTF-8 TXT, MD, LOG, CSV or JSON. File names
must start with a letter or digit; use letters, numbers, spaces, dots,
parentheses, hyphens or underscores. Type checks are not malware scanning.
Only share trusted content suitable for the agent and its model provider.

For Nginx Proxy Manager, set `client_max_body_size 30m;` for the portal host
or both chat POST locations, including `/api/v1/chat/bridge`. The extra room
covers base64 and JSON; the server caps these requests at 29 MiB. HTTP 413
can indicate a lower limit on an upstream proxy. Do not expose file downloads
through a public location. `/api/v1/chat/files/:id` requires an owner session.
File names and content are encrypted in the same database and expire with
the parent message. Allow for larger backups and disk use.

You can queue up to ten follow-ups without waiting for a reply. Henk
processes them in order in the same conversation. Follow-ups do not
interrupt an ongoing turn. The bridge waits for new work and the portal
refreshes on server events; this reduces transport delay, not inference time.
If an instruction fails or its outcome is uncertain, remaining queued
instructions expire rather than running with missing context. Also check
for expiration after a portal restart or a 15-minute queue delay.
The app stores encrypted messages and replies in SQLite, separately from the
office feed. It removes exchanges seven days after submission (on access,
startup and every minute while running); history pages contain up to 50 exchanges.
Keep backup retention consistent with this policy. Hermes has independent
session and memory retention. Clearing the token and recreating the container
disables the channel; it does not cancel work or erase Hermes conversations.

### Install the app and enable notifications

Use the HTTPS origin at the root of the site. The production build includes
a standalone manifest, locally drawn icons, and a service worker. Keep the
`Service-Worker-Allowed: /` header on the hashed worker script and allow the
manifest, icons and scripts through the proxy. Do not cache authenticated
responses. Offline navigation shows a connection message, never a cached
office, old requests, chat history or an offline command queue.

After signing in, choose **Install app** in the banner or under Account.
Dismissal snoozes the banner for seven days. Chrome and Edge can supply a
native install prompt; the browser decides when it is available. On iPhone,
open in Safari, choose Share, Add to Home Screen, then open the installed app.
On Android use Chrome's Add to Home screen / Install; on Windows use the
install icon in Edge or Chrome. Mobile navigation uses seven icon-only tabs
with accessible names and safe-area spacing. Pinch controls the office
camera, not page scale. On spacious desktops, **My team** and **Needs you**
open alongside the office with daily totals above it. **All agents** opens
the list. On phones **Team** and **Needs you** start collapsed
with counts visible. Expand the latter to see requests; a request notification
opens it directly. Under **Task board**, open any task for its own dated steps.

Open tabs and installed apps compare the loaded build with the existing
uncached session check every 30 seconds while visible, on return and on
reconnection. A changed version or CI commit shows **Refresh now** at the
top instead of reloading automatically. A container restart still ends
in-memory sessions, so the banner can also appear above login. The first
deployment introducing this feature needs a manual refresh in older clients.
Build and run with the same `VERSION` and `SPACE_COMMIT` (the Dockerfile
uses the `GIT_COMMIT` build argument for both stages).

In live mode choose **Account → Enable notifications** separately on each
device. Notification permission is requested only from that action. The
server generates and stores its VAPID pair and device subscriptions encrypted
in the existing SQLite database. No new secret, inbound VM port or third-party
SDK is required. The server needs outbound HTTPS to the device browser's push
service (Apple, Google, Mozilla or Microsoft). Push is optional; the live
portal and in-app counters work without it. Preserve `APP_KEY` and the database
across container updates. The device registration is removed on explicit
logout, opt-out, owner reset or a permanent endpoint rejection; it expires
after a year. An opted-in device can get generic alerts even while signed
out by session timeout. Opening any details still requires login.

The icon count combines fresh confirmed requests with unread portal replies
from Henk. A visible chat clears only replies brought into view. No Discord
transcript, agent name, task title, prompt or answer is placed in the push
payload. Repeated snapshots, unconfirmed prompts, advisory questions and
demo events do not generate push. iOS/iPadOS 16.4+ requires an installed
Home Screen app and notification permission. Where numeric badges aren't
supported (including many Android launchers), the OS may show a notification
dot instead. The title and chat button also show counts. Closed apps update
on visible pushes, not silent background refreshes; reopening reconciles counts.

Upgrade the app **before** the [0.0.23 chat bridge](collector/README.md#protected-replies-0023).
The 0.0.22 monitoring collector and observer need no change for this update.
Older bridges still support text but cannot selectively mask replies. Back up SQLite before
upgrading; restore that backup and matching old collector for a downgrade.

### Upgrade, backup, migration and recovery

Stop the stack and back up the complete `DATA_PATH` folder and the protected
Dockhand settings separately before an update. Pull and recreate with the same
path, check `/healthz`, then sign in. For restoration stop the stack, restore
the folder with its original permissions, restore the matching `APP_KEY` and
image tag and start it again. To move data, stop first, copy the entire folder
to a new empty persistent directory, compare the copies, change `DATA_PATH`,
then deploy. Keep the original until verified. Changing the variable alone
does **not** move data. The first demo had no database to migrate.

If all login methods are lost, a trusted host operator can stop the stack,
back it up, set a new `SETUP_KEY` in its environment, and run
`docker compose run --rm --no-deps space node server/recover.ts --reset-owner`
from the same stack with the same settings. This deletes the owner credentials,
not events. On startup with no owner the app clears portal chat history.
Start the stack, enroll again and remove the setup key.

## Local design preview

Use Node.js 24 LTS and npm. From the checkout:

```sh
npm ci
npm run dev
```

Open the loopback address Vite prints. Stop with Ctrl+C. Vite development mode
only runs the simulator, without login or real data. Never publish the dev server.
Refreshing resets the in-memory simulation.
To update, switch to the reviewed revision, repeat `npm ci` and restart.

Select a name, desk, character or request to focus it. Use Tab and Enter to reach the
same operations without a mouse. Escape closes the inspector. Drag to orbit, scroll to
zoom, or use the camera buttons. With a desk label or camera button focused, use
arrow keys to orbit and tilt, and +/− to zoom. Reset returns to the whole room.
The office opens on desktop and phones. **List** remains available and
replaces the canvas without WebGL 2. Reduced motion skips camera flights
and character animation. The clock and lighting use Amsterdam time (day: 07:00–19:00).

Each agent's opaque ID determines its robot's finish, headgear, eyes and badge.
The same design appears in the lightweight roster and inspector, even after the
roster changes.

The scenario selector offers the working day, a handoff, meetings and breaks,
12 or 40 agents, old observations and a lost connection. Select **Meetings and breaks**
to see four agents at the meeting table and three on the sofa, then a shared
break after 15 seconds and the return to desks after 30 seconds. The office
reserves individual seats and expands the shared area for larger teams.
For live meetings, use a [gateway-hosted Hermes Group Chat](collector/README.md#live-meetings)
with the updated collector and observer. Ordinary task delegation is not a meeting.
**Questions and requests** shows an agent using a tool while a different task
needs input. **Needs you** counts confirmed task questions and live
blocking prompts separately. Only a live blocking prompt raises a hand.
Discord hints and unconfirmed prompts do not count. See
[requests and Discord questions](collector/README.md#requests-and-discord-questions).
In the working day, tools change every 15 seconds, a visitor
leaves after 40 seconds and the one-minute cycle repeats. The samples are invented
test fixtures. Names, requests and summaries are not real user data.

## Architecture

`src/simulator.ts` produces [v1 events](EVENTS.md). `src/events.ts` validates them,
keeps bounded history and derives fresh state. The React roster, inspector and lazy
Three.js scene read only this projection. The English and Dutch interface and
simulator text live in `src/en.ts` and `src/nl.ts`. The app translates built-in
captions, not the names, task descriptions or messages you supply.
There are no remote assets or analytics. The install reminder uses a local
timestamp. The browser manages its own push subscription. See [credits](CREDITS.md).

In production `server/app.ts` receives the same schema, `server/store.ts` writes
it to SQLite and `src/feed.ts` consumes the authenticated stream. History and
current observations are distinct. Only send pre-sanitised summaries. The
collector filters locally before enqueueing; the server never reads Hermes files.
One installation accepts one source with many profiles, not multiple independent
collectors sharing a token.

## Checks and release boundaries

```sh
npm run build
npm test
npx playwright install --only-shell chromium
npm run test:browser
```

Browser tests serve the compiled build through a temporary Node server. The
[CI workflow](.github/workflows/checks.yml) and [container publication](.github/workflows/publish.yml)
use standard GitHub-hosted Ubuntu 24.04 runners. Application checks run only
for same-repository branches. Browser tests run inside the matching official
Playwright container with no external network or host Chromium dependency. CI also builds the
image and runs `node scripts/check-container.mjs <image>` with a private test bind.
`npm ci` configures `.githooks` for this worktree unless another hooks path exists.
All paths except Markdown and text docs are protected. Stage changes, run `npm run bump`,
then `git add VERSION` before committing. The helper raises the patch once against `HEAD`;
CI compares to the PR base. Target `beta`; only the owner promotes `beta` to `main` via PR.
The owner configures the default branch and required protection checks in GitHub.
Pushes to `beta` publish GHCR `beta` and `beta-<sha>` for amd64 and arm64. A
`vX.Y.Z` tag matching `VERSION` on the stable branch publishes `X.Y.Z`, `latest`
and `stable`. PR builds do not push an image.

See [engineering scope and measurements](app-engineering-conformance.md).
