# AI Agent Space guide

[Overview and quick start](README.md) · [Release notes](CHANGELOG.md) · [Ubuntu collector](collector/README.md)

Start with [Unraid and Dockhand](#unraid-and-dockhand) for a hosted installation,
or [local design preview](#local-design-preview) for a simulator without real data.
The monitor is read-only. [Owner chat](#optional-chat-with-henk) is a separate,
optional channel that can send instructions to the default agent.

| I want to… | Go to |
|---|---|
| Find a blocked task or inspect a session | [List, activity, board and planning](#list-activity-board-and-planning) |
| Set up HTTPS, live updates or Authentik | [Proxy](#nginx-proxy-manager-and-isolated-network) · [Access policy](#access-policy) |
| Assign seats, choose a project manager or add a logo | [Office settings](#office-settings) · [Project tables](#project-and-specialist-tables) |
| Connect the knowledge base or message the coordinator | [Wiki](#wiki) · [Owner chat](#optional-chat-with-henk) |
| Install the app or receive alerts | [Installation and notifications](#install-the-app-and-enable-notifications) |
| Update, move or recover an installation | [Backups and recovery](#upgrade-backup-migration-and-recovery) |
| Develop or contribute | [Architecture](#architecture) · [Checks and release boundaries](#checks-and-release-boundaries) |

## List, activity, board and planning

In **Lijst**, toggle **Groeperen op rol** to group agents by their displayed
role, including manual overrides. Each time grouping is enabled, all roles
start collapsed with their agent counts visible. Expand roles independently;
selecting a request opens the corresponding group and agent card.
Select a card to expand its current work,
activity, assigned tasks, recent sessions, requests, last error and schedule
in place. Select it again or press Escape to collapse. The office keeps its
overlay. **Actieve sessie** requires fresh observer evidence; **Laatste sessie**
is historical, not proof of current work. Start time, model and token count
refer to the indicated session, not the subscription period.

In the list or office inspector, expand an entry under **Recente sessies**.
The read-only log follows that agent and session, even if the agent starts
another turn elsewhere. It shows up to 200 observed steps, newest first.
This is not a conversation transcript. Missing observations are not recovered
from Hermes. With a 0.0.24 collector only retained session-linked status
changes can be shown. No approval, execution or messaging action is provided.

**Activiteit** combines role, agent, status and text filters. Rows use the
task and session observed at that transition, not the agent's current task.
They can include a safe command label, a blocking question, an error or a
handoff target. Unknown information is not reconstructed from later work.

**Takenbord** combines agent and group/role filters. Cards and task details show
total execution time across attempts as `hh:mm`, excluding waiting gaps.
Unavailable metrics appear as a dash, never an invented zero.

**Planning** offers **Taak aanpassen** and **Taak verwijderen** through the optional
live chat with Henk. Describe the change or review the deletion, select
**Controleren in chat**, then explicitly send the draft. Existing chat drafts
are never overwritten. Henk must resolve the exact profile/job reference against
the current schedule and perform the operation using his existing permissions.
An answer is not proof of a schedule change: only a new collector observation
updates the planning cards. These controls are unavailable in demo mode or
without owner chat; older collectors without job IDs need an update.

Deploy the **0.0.26+ app before the 0.0.26 monitoring collector**: earlier
strict servers may reject the new optional fields. Collectors before 0.0.24
cannot identify the active session. Version 0.0.26 adds individual steps.
No collector update is required for the project tables. See the
[Windows/Ubuntu update commands](collector/README.md#session-history-0026).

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

Open **Account → Rollen & uiterlijk** to preview an outfit, change a role's
colours, accessories, department and desk, or add a custom role. **Per agent**
overrides the role, seniority or design for one profile. Clear the personal
outfit checkbox to inherit role changes again. **Kantoorindeling** groups
unassigned seats by department and role; fixed desks take priority. If a
fixed desk falls outside a smaller roster, the agent gets a temporary seat.
The owner saves these settings in SQLite, separately for each source and
demo/live mode. They do not change agent permissions or Hermes profiles.
**Over deze app** shows the version, channel, CI build revision when available,
release notes, privacy information and component credits.

#### Project and specialist tables

In **Account → Kantoorindeling → Projecttafels**, enter a project name and
press **+**. Choose **8, 12 or 16** seats under **Tafelgrootte**. Existing
tables keep eight seats by default. The optional project manager occupies
one seat. A smaller size is unavailable while it would displace members,
including profiles currently missing from the feed. Choose a logo and save.
The banner above the round table displays the project and manager; zoom in
for full labels. Select Security or Documentatie to set a team logo.
PNG, JPEG and WebP images
up to 5 MiB are resized locally to a small PNG before saving in the same
owner-only settings. Without a logo the banner uses the first two characters.
No remote image URLs are loaded. The wardrobe POST accepts at most 2 MiB;
allow at least that much at the proxy for installations with many logos.

In **Tafelgenoten**, search by name, role or assigned project. **Projectprefix**
defaults to the table name; set an abbreviation such as `dv-` if needed.
Combine the prefix filter with **Niet aan deze tafel** to find potential
members, or **Zonder project** for agents still available. Matching uses the
visible name or role, ignores case and accents, and recognizes separated
names such as `dv-coder`, `DV_reviewer` and `pjm-dv`. An alias can hide a
prefix; the browser cannot recover it from an opaque ID. A match never
assigns a seat. The project beside a role reflects the actual assignment,
not a naming convention, and role grouping stays independent of projects.

**Werkplekken** moves an agent between projects or back home. Each agent has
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
usual seats stay reserved. In demo mode choose **Simulatie → 40 agenten**
to try the layout with a larger roster without connecting a collector.

**Example:** keep Henk as the cross-project coordinator and use a separate
`pjm-<project>` profile for each project's planning, milestones, dependencies
and escalations. For example, assign
`pjm-discvault` to DiscVault and `pjm-marktkraam` to Marktkraam. Give each
only the context and access appropriate to that project. Shared specialists
remain independent. After the collector discovers a profile, assign it to
the matching table and select it as **Projectmanager (PjM)**. Selecting a
manager is a display setting; the portal never creates profiles or grants access.

On desktop the office spans the full workspace behind **Jij bent nodig**
and **Team**. The panels stay clickable and the space below them remains
available for camera gestures. Drag with one finger to rotate the office.
Pinch around the midpoint of two fingers or use the wheel or trackpad over
the office. Only the 3D camera zooms,
without preset limits; navigation, dialogs and panels stay at their original
size and position. The overview's orientation, target and relative zoom survive
navigation and temporary agent close-ups. Only the camera coordinates and zoom
are saved in session storage for reloads in the same tab. **Hele kantoor**
clears the manual view and restores the initial framing.

### Wiki

Set `WIKI_GITHUB_TOKEN` in the server environment (and update the Compose stack)
to a fine-grained token limited to **Contents: read-only** on
`Flux76HQ/wiki-for-agents`. Leave it empty to disable access. Only the signed-in
owner can read `/api/v1/wiki`. The server checks `main` when opening or refreshing
a page and caches a revision in memory. It downloads one ZIP per revision, keeps
Markdown and images under `agent-wiki/` only (64 MiB combined), and writes nothing
to disk. Allow outbound HTTPS to api.github.com and codeload.github.com.

Open **Wiki** or `/#wiki/home.md` and search titles, paths, descriptions and full
Markdown text. All search words must match, in any order and regardless of case.
Search uses the in-memory snapshot without calling GitHub. Use **Vernieuwen**
after a merge. Reading does not require chat. With live owner chat enabled,
**Vraag Henk om een wijziging** prepares a draft with the document, revision,
optional section and request. Review it in chat before sending. Henk is asked to
check the current document, involve `writer` and return a PR link to the owner.
That handoff requires the agents to be configured separately; the portal cannot
create or merge wiki changes.

### Optional chat with Henk

The default deployment remains read-only. To enable **Chat met Henk** alongside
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
`Flux76HQ/wiki-for-agents`, Wiki.js, `#wiki/` or `agent-wiki/` open in the
portal's Wiki tab instead, showing the current version. Chat HTML remains text.

With the 0.0.23 bridge, a reply can show **[AFGESCHERMD]** in place of a
complete sensitive configuration line. Ambiguous cases remain blocked. For
either outcome, **Vraag veilig antwoord opnieuw** prepares a text-only request
for a safe summary. Review it and choose **Versturen**. It does not copy the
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

After signing in, choose **App installeren** in the banner or under Account.
Dismissal snoozes the banner for seven days. Chrome and Edge can supply a
native install prompt; the browser decides when it is available. On iPhone,
open in Safari, choose Share, Add to Home Screen, then open the installed app.
On Android use Chrome's Add to Home screen / Install; on Windows use the
install icon in Edge or Chrome. Mobile navigation uses six icon-only tabs
with accessible names and safe-area spacing. Pinch controls the office
camera, not page scale. **Team** and **Jij bent nodig** start collapsed
with counts visible. Expand the latter to see requests; a request notification
opens it directly. Under **Takenbord**, open any task for its own dated steps.

Open tabs and installed apps compare the loaded build with the existing
uncached session check every 30 seconds while visible, on return and on
reconnection. A changed version or CI commit shows **Nu verversen** at the
top instead of reloading automatically. A container restart still ends
in-memory sessions, so the banner can also appear above login. The first
deployment introducing this feature needs a manual refresh in older clients.
Build and run with the same `VERSION` and `SPACE_COMMIT` (the Dockerfile
uses the `GIT_COMMIT` build argument for both stages).

In live mode choose **Account → Meldingen inschakelen** separately on each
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
The office opens on desktop and phones. **Lijst** remains available and
replaces the canvas without WebGL 2. Reduced motion skips camera flights
and character animation. The clock and lighting use Amsterdam time (day: 07:00–19:00).

Each agent's opaque ID determines its robot's finish, headgear, eyes and badge.
The same design appears in the lightweight roster and inspector, even after the
roster changes.

The scenario selector offers the working day, a handoff, meetings and breaks,
12 or 40 agents, old observations and a lost connection. Select **Overleg en pauze**
to see four agents at the meeting table and three on the sofa, then a shared
break after 15 seconds and the return to desks after 30 seconds. The office
reserves individual seats and expands the shared area for larger teams.
For live meetings, use a [gateway-hosted Hermes Group Chat](collector/README.md#live-meetings)
with the updated collector and observer. Ordinary task delegation is not a meeting.
**Vragen en verzoeken** shows an agent using a tool while a different task
needs input. **Jij bent nodig** counts confirmed task questions and live
blocking prompts separately. Only a live blocking prompt raises a hand.
Discord hints and unconfirmed prompts do not count. See
[requests and Discord questions](collector/README.md#requests-and-discord-questions).
In the working day, tools change every 15 seconds, a visitor
leaves after 40 seconds and the one-minute cycle repeats. The samples are invented
test fixtures. Names, requests and summaries are not real user data.

## Architecture

`src/simulator.ts` produces [v1 events](EVENTS.md). `src/events.ts` validates them,
keeps bounded history and derives fresh state. The React roster, inspector and lazy
Three.js scene read only this projection. Dutch copy and sample text live in `src/nl.ts`.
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

Browser tests serve the compiled build through a temporary Node server. CI jobs require Flux76HQ
`self-hosted`, `linux`, `x64` runners with access to this repository. The demo
job runs only for same-repository branches. Follow the [runner guide](https://github.com/Flux76HQ/App-Guidance/blob/main/shared/infrastructure/github-runners.md)
for Docker and Python prerequisites. Browser tests run inside the matching official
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
