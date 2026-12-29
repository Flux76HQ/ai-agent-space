# AI Agent Space

**Local visual review only.** This is a read-only simulator, not an authenticated service.
It never connects to a VM. Do not publish `dist/` or expose the preview through a proxy.

## Run and stop

Use Node.js 24 LTS and npm. From the checkout:

```sh
npm ci
npm run dev
```

Open the loopback address Vite prints. Stop with Ctrl+C. A successful `GET /` and the
visible **DEMO** badge are the preview smoke check. There is no service health endpoint,
database, backup, restore or deployment yet. Refreshing resets the in-memory simulation.
To update, switch to the reviewed revision, repeat `npm ci` and restart.

Select a name, desk, character or request to focus it. Use Tab and Enter to reach the
same operations without a mouse. Escape closes the inspector. Drag to orbit, scroll to
zoom, or use the camera buttons. With a desk label or camera button focused, use
arrow keys to orbit and tilt, and +/− to zoom. Reset returns to the whole room. The list starts on
phones and replaces the canvas without WebGL 2. Reduced motion skips camera flights
and character animation. The clock and lighting use Amsterdam time (day: 07:00–19:00).

The scenario selector offers the working day, a handoff, twelve agents, old observations
and a lost connection. In the working day, tools change every 15 seconds, a visitor
leaves after 40 seconds and the one-minute cycle repeats. The samples are invented
test fixtures. Names, requests and summaries are not real user data.

## Architecture

`src/simulator.ts` produces [v1 events](EVENTS.md). `src/events.ts` validates them,
keeps bounded history and derives fresh state. The React roster, inspector and lazy
Three.js scene read only this projection. Dutch copy and sample text live in `src/nl.ts`.
There are no remote assets, analytics or browser storage. See [credits](CREDITS.md).

The intended next boundary is an authenticated application with its own SQLite store
and server-sent events. A later, isolated collector initiates HTTPS **outbound** to the
reverse proxy; neither the app nor the browser will read VM files or dial the VM.
Those parts, including collector-side redaction, are **not** in this preview.

## Checks and release boundaries

```sh
npm run build
npm test
npx playwright install --only-shell chromium
npm run test:browser
```

Browser tests serve the compiled build on loopback. Both CI jobs require Flux76HQ
`self-hosted`, `linux`, `x64` runners with access to this repository. The demo
job runs only for same-repository branches. Provision the Chromium system libraries
once on the host following the [runner guide](https://github.com/Flux76HQ/App-Guidance/blob/main/shared/infrastructure/github-runners.md);
CI installs only the matching headless browser, without `sudo`.
`npm ci` configures `.githooks` for this worktree unless another hooks path exists.
All paths except Markdown and text docs are protected. Stage changes, run `npm run bump`,
then `git add VERSION` before committing. The helper raises the patch once against `HEAD`;
CI compares to the PR base. Target `beta`; only the owner promotes `beta` to `main` via PR.
The owner configures the default branch and required protection checks in GitHub.
No images are published at this stage. Future `beta` builds track integration; `latest`
and `stable` are reserved for tagged `vX.Y.Z` releases on `main`.

See [engineering scope and measurements](app-engineering-conformance.md).
