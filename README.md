<div align="center">

<img src="public/icon-192.png" alt="AI Agent Space" width="128">

# AI Agent Space

**See who's working, who's stuck and who needs you.**

A self-hosted 3D office for [Hermes Agent](https://hermes-agent.nousresearch.com/docs). Follow a task from a project table to a handoff, or switch to a compact list on your phone.

🇬🇧 **English** · 🇳🇱 [Nederlands](README.nl.md)

[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20PWA-blue)](#getting-started)
[![Self-hosted](https://img.shields.io/badge/self--hosted-Docker-2496ED?logo=docker&logoColor=white)](#installation-self-hosted)
[![Interface](https://img.shields.io/badge/interface-NL%20%7C%20EN-lightgrey)](#language)
[![Images](https://img.shields.io/badge/Linux-amd64%20%7C%20arm64-375B68)](#stable-and-beta)

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-flux76-FFDD00?logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/flux76)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-flux76-FF5E5B?logo=kofi&logoColor=white)](https://ko-fi.com/flux76)

[User and operator guide](GUIDE.md) · [Set up Hermes](GUIDE.md#set-up-hermes-on-ubuntu) · [Connect the collector](collector/README.md) · [Release notes](CHANGELOG.md) · [Report a bug](https://github.com/Flux76HQ/ai-agent-space/issues/new)

<img src="docs/screenshots/space-en.webp" alt="AI Agent Space office with team, requests, daily totals and subscription meters" width="960">

<sub>DEMO · Simulated activity and account usage. <a href="docs/screenshots/office-en.webp">See a 40-agent setup with project tables.</a></sub>

</div>

---

## Contents

- [Why AI Agent Space?](#why-ai-agent-space)
- [Features](#features) · [Screenshots](#screenshots)
- [Getting started](#getting-started) · [Language](#language) · [Configuration](#configuration)
- [Running it](#running-it) · [Data and backups](#data-and-backups)
- [Architecture](#architecture) · [Stable and beta](#stable-and-beta)
- [Contributing](#contributing) · [Privacy and security](#privacy-and-security)
- [Support AI Agent Space](#support-ai-agent-space) · [License](#license)

## Why AI Agent Space?

A developer can be running a tool while a different task is waiting for your answer. Open **Needs you** to see confirmed requests in order of urgency, then select one to find the agent and the work behind it. A possible Discord question stays separate from a confirmed blocker.

The office shows what the collector observed. If an observation is more than 60 seconds old, the app marks it as stale. Silence does not mean that an agent has finished, gone offline or taken a break.

## Features

- **Office** — Rotate the office, zoom in or select a robot to inspect its work. Visitors represent temporary subagents. Agents walk through the corridor to a lounge or meeting room when the corresponding state is observed. The wall display and lighting follow Europe/Amsterdam time.
- **Project tables** — Choose 8, 12 or 16 seats, upload a logo and select a project manager from the members. Search by name, role or project. Combine a prefix like `atlas-` with **Not at this table** to find colleagues still missing from the table. Only an explicit assignment changes their seat.
- **List** — Group agents by role and expand only the teams you need. Each card shows the assigned project, current work, recent sessions, model, reported tokens, errors and jobs. Expand a session for up to 200 observed steps, not a transcript or a cost estimate.
- **Task board, Activity and Schedule** — Follow a task across attempts, inspect its recorded run time, filter the timeline and check when a job runs next and how it last finished.
- **[Usage](GUIDE.md#usage)** — Compare Claude, GPT and other token totals by agent or current project. See reported subscription percentages and reset times separately with the [optional quota timer](collector/README.md#usage-and-account-limits).
- **Optional extras** — Install the web app, enable private alerts per device, connect [owner chat](GUIDE.md#optional-chat-with-henk) or read the [wiki](GUIDE.md#wiki) from your own GitHub repository. Monitoring works without any of these extras.

## Screenshots

| Sign in with a passkey | Task result and history |
|:---:|:---:|
| <img src="docs/screenshots/login-en.webp" alt="Henk welcomes you to the sign-in screen" width="410"> | <img src="docs/screenshots/task-en.webp" alt="A completed demo task with a copyable summary and expandable steps" width="530"> |

| Project tables | Finding tablemates | On a phone |
|:---:|:---:|:---:|
| <img src="docs/screenshots/tables-en.webp" alt="A 16-seat table beside a 12-seat table, with project banners and managers" width="410"> | <img src="docs/screenshots/members-en.webp" alt="Filtering 40 simulated profiles by prefix and reading each member's role and project" width="410"> | <img src="docs/screenshots/phone-en.webp" alt="Mobile search and assignment filters above the list of tablemates" width="155"> |

<img src="docs/screenshots/usage-en.webp" alt="Usage: subscription limits and reset times above token totals by agent" width="960">

The screenshots use example data. Sign-in options depend on your configuration. [Explore the seating controls](GUIDE.md#project-and-specialist-tables) or [show subscription meters in the office](GUIDE.md#usage).

## Getting started

### Language

The app follows the first supported language in your browser preferences and uses English if neither Dutch nor English is listed. Choose **Nederlands** or **English** at sign-in or under [Account → Language](docs/screenshots/language-en.webp). The choice is saved in that browser. Choose **Automatic (browser)** to follow the browser again. In the local design preview, use the selector in the header.

Built-in labels, sample data and notifications follow your choice. Your own names, tasks, messages and wiki articles stay in their original language. The office clock stays on Amsterdam time.

### Try the office without Hermes

From a checkout with Node.js 24 and npm:

```sh
npm ci
npm run dev
```

Open the loopback URL printed by Vite. Select **Simulation → Meetings and breaks** to watch agents change rooms, or **40 agents** to see a larger team. Press `Ctrl+C` to stop. This local preview has no login or live connection. Do not expose it on a network. To save settings or try sign-in, use the Docker deployment with `OFFICE_MODE=demo`.

### Installation (self-hosted)

Use Docker Compose on Linux, a persistent local directory and an HTTPS origin behind a reverse proxy. For Unraid or Dockhand, follow the [stack setup](GUIDE.md#unraid-and-dockhand).

1. Copy [.env.example](.env.example) to `.env` beside [docker-compose.yml](docker-compose.yml). Keep it private. Set `AI_AGENT_SPACE_TAG=beta` to try the published beta. The Compose default, `latest`, requires a published stable image.
2. Create the directory named by `DATA_PATH` on the **Docker host** and grant the configured UID/GID write access. Set the exact `PUBLIC_ORIGIN`. Run `openssl rand -hex 32` **three times** and use a different result for each of `APP_KEY`, `SETUP_KEY` and `COLLECTOR_TOKEN`.
3. Pick `OFFICE_MODE=demo` for an authenticated trial or `live` for real observations. Configure [HTTPS and streaming](GUIDE.md#nginx-proxy-manager-and-isolated-network). Sign in to GHCR with package read access if required.
4. Start the stack and check the HTTP status. Substitute your host port if you changed it.

   ```sh
   docker compose up -d
   curl -i http://127.0.0.1:3080/healthz
   ```

5. Expect **204 No Content**. Open the HTTPS origin, enter the setup key and register a sign-in method. Clear `SETUP_KEY`, run `docker compose up -d` again and sign back in. Add a second way to sign in under **Account**.
6. For live monitoring, [set up Hermes on Ubuntu](GUIDE.md#set-up-hermes-on-ubuntu) or [connect an existing installation](GUIDE.md#connect-an-existing-installation). An empty live office is normal before the first delivery. Demo and live layouts are stored separately.

### What runs on the Hermes machine?

The Docker image runs the portal, not the agents. On the Ubuntu machine, each Hermes profile gets its own desk. A local collector sends filtered observations over outbound HTTPS. Enable the observer plugin on each profile whose live activity you want to see. You do not need Discord, a public Hermes endpoint or the Hermes API server for monitoring.

The [Ubuntu walkthrough](GUIDE.md#set-up-hermes-on-ubuntu) covers the model provider, profiles, optional Discord text and voice, and a first live check. **Henk** is the example coordinator and the name used by the chat interface. You can keep your existing default profile.

### Install as an app

Choose **Account → Install app** in a supported browser. On iPhone or iPad, use Safari → Share → Add to Home Screen. Sign in to the installed app separately. [Notifications are optional](GUIDE.md#install-the-app-and-enable-notifications). Without WebGL 2, the app opens **List** instead of the office.

## Configuration

| Setting | What to configure |
|---|---|
| `AI_AGENT_SPACE_TAG` | Image channel or pinned version. See [Stable and beta](#stable-and-beta). |
| `DATA_PATH`, `PUID`, `PGID` | Existing absolute host directory and its writable UID/GID (default `99:100`). The container mounts it at `/data`. |
| `PUBLIC_ORIGIN`, `WEB_PORT` | Browser origin without a trailing slash, e.g. `https://agents.example.org`. Port `3080` on the host forwards to `3000` in the container. |
| `APP_KEY`, `SETUP_KEY` | Persistent encryption key and temporary owner enrollment key. Back up the former separately and clear the latter after setup. |
| `OFFICE_MODE`, `SOURCE_ID`, `COLLECTOR_TOKEN` | `live` or `demo`, one source ID (default `office`) and a dedicated ingestion token. Match the source and token on the VM. |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Optional. Set all three for [Authentik](GUIDE.md#access-policy); register the exact callback at `/auth/callback` on your origin. |
| `CHAT_BRIDGE_TOKEN` | Optional, independent token for [owner chat](GUIDE.md#optional-chat-with-henk). Leave blank to disable. |
| `WIKI_GITHUB_REPOSITORY`, `WIKI_GITHUB_TOKEN` | Optional [wiki](GUIDE.md#wiki). Set both the GitHub `owner/repository` and a read-only token, including when upgrading from a token-only setup. |
| `WIKI_JS_ORIGIN` | Optional HTTPS origin for recognising Wiki.js links in chat, e.g. `https://wiki.example.org`. |

## Running it

| Task | Command or check |
|---|---|
| Start or recreate | `docker compose up -d` |
| Check the container | `docker compose ps` and `curl -i http://127.0.0.1:3080/healthz` |
| Check live data | Sign in and verify a fresh observation. A healthy database does not prove the collector is connected. |
| Inspect logs | `docker compose logs --tail=100 space` |
| Stop | `docker compose down` |
| Update | Take a stopped backup, then `docker compose pull` and `docker compose up -d`. Check health, sign in and choose **Refresh now** if offered. |

### Nginx Proxy Manager and isolated network

Terminate TLS at the proxy. Preserve `Host` and `Authorization`, disable buffering and caching on `/api/v1/live`, and allow the stream to stay open. The VM makes outbound HTTPS requests; no inbound Hermes port is needed. See the [network table, SSE settings and ingestion probe](GUIDE.md#nginx-proxy-manager-and-isolated-network).

## Data and backups

SQLite lives at `/data/space.sqlite`. Stop the stack before copying **all of `DATA_PATH`**, including journal files. Store the protected configuration and matching `APP_KEY` separately. To restore, stop the stack, restore the folder and permissions, reinstate the original key and matching image, then start and check sign-in and live data. Changing `DATA_PATH` alone does not move anything.

[Migration and owner recovery](GUIDE.md#upgrade-backup-migration-and-recovery) · [Back up the VM collector separately](collector/README.md#update-rotate-stop-or-remove)

## Architecture

```mermaid
flowchart LR
  subgraph VM["Ubuntu VM"]
    H["Hermes profiles and observer"] -->|Local observations| C["Read-only collector"]
  end
  C -->|Filtered events over HTTPS| P["Reverse proxy"]
  P --> S["Node.js and Fastify"]
  S <--> D[("SQLite")]
  S -->|Authenticated SSE via proxy| W["React office and list"]
```

The collector filters metadata before queuing it. The server validates the [v1 event contract](EVENTS.md), keeps bounded history and streams changes to the browser. The simulator uses the same format. The 3D view loads Three.js and React Three Fiber on demand. One installation monitors one source, one Hermes root and one board.

## Stable and beta

| Channel | Image tags on `ghcr.io/flux76hq/ai-agent-space` | Published by |
|---|---|---|
| Beta | `beta`, `beta-<commit SHA>` | A push to `beta` |
| Stable | `latest`, `stable`, `X.Y.Z` | A matching `vX.Y.Z` tag on a commit reachable from `main` |

Use separate data directories for stable and beta. A merge into `main` alone does **not** publish a stable image. See the [release notes](CHANGELOG.md), [version file](VERSION) and [publication workflow](.github/workflows/publish.yml).

## Contributing

Target `beta` with a same-repository pull request. Only `beta` can be promoted to `main`. With dependencies installed, run `npm run build`, `npm test`, then `npm run test:browser` after `npx playwright install --only-shell chromium`. See [versioning and CI](GUIDE.md#checks-and-release-boundaries) and [engineering notes](app-engineering-conformance.md).

## Privacy and security

One owner can sign in with a passkey, a password plus TOTP, or OIDC. Password sign-in can be disabled after setting up a working alternative. The monitor does not export prompts, transcripts, file contents or tool output. Keep secrets out of names and task titles. No runtime analytics, remote fonts or CDNs are required.

When asking for help, use **DEMO** to reproduce the issue. Share the version, steps and expected behaviour. Never attach `.env`, a Hermes home, databases, raw logs, tokens, login links or screenshots of live work. See [safe diagnostics](GUIDE.md#troubleshooting-without-sharing-private-data).

### Optional chat with Henk

Chat is **off by default**. Unlike monitoring, it can instruct the default agent to act with its existing permissions. Schedule and wiki requests start as drafts; review them before sending. The portal retains encrypted chat and attachments for seven days. Hermes and its providers have their own retention policies. See [bridge setup, proxy limits and file handling](GUIDE.md#optional-chat-with-henk).

## Support AI Agent Space

If AI Agent Space helps you run your team, you can support development on [Buy Me a Coffee](https://buymeacoffee.com/flux76) or [Ko-fi](https://ko-fi.com/flux76).

## License

No project license has been selected. All rights reserved. See [credits and third-party licenses](CREDITS.md) for the components and artwork.

---

<div align="center">
<sub>Made with ❤️ in the Netherlands by <a href="https://flux76.com">Flux76</a></sub>
</div>
