# Hansa

A single-player Hanseatic trading game built with React, TypeScript and Vite.
[Step 2 of the roadmap](PLAN.md) starts in Lübeck on 1 May 1370. Select
**Sail to Rostock** to depart. The return voyage is available as soon as you dock.
Each crossing takes one game day. Trading comes in step 3.

- At **1×** a day lasts 30 seconds. Choose **0.5×**, **2×** or **4×** for 60, 15 or 7.5 seconds.
- **Pause** freezes time. You can still issue a sailing order or use **Advance one tick** to step through 1/30 of a day. Choose a speed to resume.
- Hiding the tab or opening **New Game** suspends the clock. Returning or cancelling restores the previous speed and pause state.
- Both markets produce and consume goods at midnight. **Stock** shows the last observed quantities and dates. Only the port where you dock updates its report. **Daily flow** shows the planned production and consumption.
- **New Game** resets the clock, ship and markets. Progress is in memory until saves are added in step 5.

## Run locally

Use a recent Node.js release (tested with Node 26) and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The scenario and its starting values live in
[`src/content/firstVoyage.ts`](src/content/firstVoyage.ts). The simulation runs
without React or a browser.

## Check a change

- `npm test` runs the simulation tests.
- `npm run typecheck` checks the TypeScript sources and tests.
- `npm run build` type-checks and writes a production build to `dist/`.
- `npm run preview` serves the production build locally.
- `npm run test:e2e` starts Vite on port 5174 and checks the desktop and phone layouts.

For browser tests, install Chromium once with `npx playwright install chromium`
or set `CHROMIUM_PATH` to an installed Chromium-based browser. The browser and
its system libraries must be available where Playwright runs. If npm runs in a
disposable Podman container, use a Playwright image matching the version of
`@playwright/test` in the lockfile. With a launcher that supports `NODE_IMAGE`:

```sh
NODE_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble npm run test:e2e
```
