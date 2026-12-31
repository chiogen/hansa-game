# Hansa

A single-player Hanseatic trading game built with React, TypeScript and Vite.
[Step 1 of the roadmap](PLAN.md) opens a new game in Lübeck. Switch between
**Stock** and **Daily flow** to compare the ports. **New Game** restores the
initial state. Time, sailing and trading are planned for later steps.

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
