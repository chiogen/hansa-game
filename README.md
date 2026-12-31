# Hansa

A single-player Hanseatic trading game built with React, Three.js, TypeScript and Vite.
[Step 4 of the roadmap](PLAN.md) starts in Lübeck on 1 May 1370 with a crewed
ship, ten empty cargo slots and 100 coins.

## Map controls

- Select Lübeck or Rostock to focus the town. The building icon beside its name opens the dated port report. Trade at the current dock with **T** or **Trade**.
- Select Seewind to focus its current port or sailing destination. The ship's gold ring and dashed course show the active voyage. The destination button starts the crossing.
- Use **WASD** or drag to pan. Zoom with the wheel or **+** and **−**. The framing button resets the camera.
- On arrival, open **Voyage summary** to compare departure cargo cost with sales, costs and realized profit at the destination. It updates until the next departure. The ledger keeps the full trading history.
- The map is a stylized two-port scenario. The illustrated harbor view remains available below the reports in development and opens automatically if WebGL 2 is unavailable.

## Try a round trip

1. Pause the clock and open **Trade**. Select grain and **Max** to quote ten units for 80 coins. Confirm the purchase.
2. Select Rostock on the map, choose **Sail to Rostock** and resume. Pause when you arrive on 2 May. Each crossing takes one game day.
3. Open **Trade** to sell the grain for 130 coins. Open it again and buy ten lumber for 70 coins.
4. Sail back to Lübeck and sell the lumber on 3 May for 140 coins. Open **Ledger** in the ship panel to check your 220-coin balance and 120-coin profit.

These totals assume no extra days pass in port. Try buying fewer grain units on the next trip. Prices change with every unit traded, so a full hold can turn a profit into a loss.

## Reading prices and profit

- **Prices** shows the buy and sell price of one unit at each port on the report date. Reports from other ports can be stale.
- **Trade** is available while docked. The clock keeps running unless paused. If the total changes, review the new amount before confirming. An order either fills completely or leaves your cargo and cash unchanged.
- **Ledger** records each payment and balance. Profit on a sale deducts the cargo's average purchase cost. Rounding differences stay with the remaining cargo. Operating costs are tracked separately and start at zero.

## Time and markets

- At **1×** a day lasts 30 seconds. Choose **0.5×**, **2×** or **4×** for 60, 15 or 7.5 seconds.
- **Pause** freezes time. You can still trade, issue a sailing order or use **Advance one tick** to step through 1/30 of a day. Choose a speed to resume.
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
- `npm run test:e2e` starts Vite on port 5174 and checks desktop and phone layouts, camera controls, selection, WebGL fallback, trade confirmations and a complete round trip.

For browser tests, install Chromium once with `npx playwright install chromium`
or set `CHROMIUM_PATH` to an installed Chromium-based browser. The browser and
its system libraries must be available where Playwright runs. If npm runs in a
disposable Podman container, use a Playwright image matching the version of
`@playwright/test` in the lockfile. With a launcher that supports `NODE_IMAGE`:

```sh
NODE_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble npm run test:e2e
```
