# Hansa

A single-player Hanseatic trading game built with React, Three.js, TypeScript and Vite.
The game starts in Lübeck on 1 May 1370 with a crewed
ship, ten empty cargo slots and 100 coins.

## Map controls

- Select a port to focus the town. The building icon beside its name opens the dated port report. Trade at the current dock with **T** or **Trade**.
- Select Seewind to focus its current port or sailing destination. The ship's gold ring and dashed course show the active voyage. The destination button starts the crossing.
- Use **WASD** or drag to pan. Zoom with the wheel or **+** and **−**. The framing button resets the camera.
- On arrival, open **Voyage summary** to compare departure cargo cost with sales, costs and realized profit at the destination. It updates until the next departure. The ledger keeps the full trading history.
- The default **First voyage** scenario has two ports. The illustrated harbor view remains available below the reports in development and opens automatically if WebGL 2 is unavailable.

## Try a round trip

1. Pause the clock and open **Trade**. Select grain and **Max** to quote ten units for 80 coins. Confirm the purchase.
2. Select Rostock on the map, choose **Sail to Rostock** and resume. Pause when you arrive on 2 May. Each crossing takes one game day.
3. Open **Trade** to sell the grain for 130 coins. Open it again and buy ten lumber for 70 coins.
4. Sail back to Lübeck and sell the lumber on 3 May for 140 coins. Open **Ledger** in the ship panel to check your 220-coin balance and 120-coin profit.

These totals assume no extra days pass in port. Try buying fewer grain units on the next trip. Prices change with every unit traded, so a full hold can turn a profit into a loss.

## Coastal trade and warehouses

Choose **New Game → Coastal trade** to add Wismar and salt. Sail to Wismar to reveal its market. From Rostock you can take lumber straight to Lübeck or sell it in Wismar and take salt home. The detour takes an extra day. Compare average net profit per day in **Ledger** after each run.

Open **Warehouses** in the ship panel to see all private stock. While docked, rent 30 slots for two coins upfront and two more each midnight. Unpaid rent comes out of future sales. **Trade → Warehouse** buys and sells directly into storage. Loading or unloading is free and moves the goods' purchase cost with them. You can release rented space once any remaining stock fits in your owned warehouses.

## Visit a town and build a warehouse

Select a known port and choose **Enter town**. The town charter shows local reputation and today's remaining needs while docked. Each missing unit you supply earns one point. Buying it back and reselling it earns no further credit against that shortage. At two points the town grants a warehouse permit.

To try construction in a fresh **First voyage** game, follow this route without making other trades.

1. Wait until 5 May in Lübeck, then sail to Rostock. Buy six lumber on 6 May and sail straight home.
2. Pause on arrival on 7 May. Enter Lübeck and sell two lumber to meet its shortage. Open **Manage storage**, rent a warehouse and unload the remaining four lumber.
3. Choose **Build warehouse**, preview a highlighted lot and confirm. Four stored lumber and 30 coins are spent immediately. The ledger counts the construction payment and the purchase cost of the lumber as expenses.
4. Resume the clock. You can visit another town or sail away during the two-day build. The finished warehouse adds 30 permanent slots. Release the rental when your goods fit in owned storage to stop paying rent.

The ports share one street layout. Pedestrians follow the streets while the town is visible and the clock is running. Without WebGL, use the building icon in the header to open the port report and choose **Visit** for the lot list.

## Production and population

Choose the building icon beside the port name for its dated **Market**, **People** and **Production** reports. The header shows the population and happiness from your last report. A visit with your ship refreshes local information.

Every midnight, the town assigns workers, runs its farms, logging camp, sawmill, weavers and any salt pans, then fills household orders. Municipal crews use market stock. They expand the next batch after an outstanding shortage and stop when their output would exceed 60 units of that good. Each forest regrows five trees daily up to 90.

Half the population can work. Laborers and merchants buy staples and fuel. Merchants order cloth when daily wages reach 30 coins and laborers join at 45. Recent supply and employment determine happiness. Each week a town can gain a resident at 80% happiness if there is space or lose one below 60%. Towns start with 100 residents and 112 beds. West Gate opens at 105 and East Gate at 110.

Choose **Enter town → Architect** to see the local permit requirements. Reputation stays with the town and is never spent.

| Building | Reputation | Lumber | Coins | Days | Benefit |
| --- | ---: | ---: | ---: | ---: | --- |
| Warehouse | 2 | 4 | 30 | 2 | 30 permanent slots |
| House | 3 | 3 | 20 | 2 | 12 more beds |
| Logging camp | 4 | 3 | 25 | 2 | 3 trees become 3 logs per workday |
| Sawmill | 4 | 5 | 35 | 3 | 3 logs become 4 lumber every two workdays |
| Public well | 6 | 4 | 40 | 3 | Adds 5 points to the happiness target |

Private crews use your warehouse and each workshop pays two workers two coins apiece per workday. Pay comes out of company cash and counts as an operating expense. Check the project under **Architect** to see a stalled order or pause a workshop. Missing inputs, insufficient labor, full output storage or insufficient wages stop work without charging for that day.

For example, build a sawmill, buy three logs through **Trade → Warehouse** and leave at least one free slot. After two workdays the mill replaces those logs with four lumber. You can spend the lumber on a warehouse or sell it. If the town has no lumber for your first project, bring a shipment from Rostock and unload it into rented storage.

## Automate a trade route

1. In a fresh **First voyage**, open **Trade route** in the ship panel. The example buys up to ten grain in Lübeck at seven coins or less and sells in Rostock at 14 coins or more.
2. Choose **Start route**. The first order buys four units for 26 coins. Close the window and let time run. The first sale brings in 58 coins. The ship returns empty and repeats the orders.
3. Reopen **Trade route** to see completed loop profit, time idle at the dock and reasons for skipped or partial orders. **Take manual control** finishes the current crossing without running arrival orders. Dock before editing and restarting.

Routes start at the current dock and cycle through known markets. Actions run in the order shown. Prices apply to each unit, and a load reserve leaves that many units in the local warehouse.

## Commission a second ship

1. In a fresh **First voyage**, buy ten grain in Lübeck. Wait until 5 May, sail to Rostock, sell the grain and buy seven lumber.
2. Sail home and pause on 7 May. Sell two lumber to fill the local shortage and reach two reputation. Rent a warehouse and unload five lumber.
3. Choose **Enter town → Shipyard** on the slipway. Confirm the Snaikka order. The yard takes payment and stored lumber immediately. Close the window and run the clock for three days. Check **Order list** for progress.
4. Open **Fleet** beside the ship name, select Schwalbe 1 and choose **Hire crew**. The first week costs five coins. Close the window to command the ship.

| Hull | Hold | Crew | Crossing | Wear per leg | Coins | Lumber | Build time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Merchant cog | 10 | 8 | 24 h | 3% | 125 | 8 | 4 days |
| Snaikka | 7 | 5 | 16 h | 5% | 80 | 5 | 3 days |

Crew cost one coin per sailor each week. Seewind starts with the first week paid. When funds run short, unpaid sailors leave at the dock. A company with fewer than 40 coins can take a **Harbor job** in Fleet for 40 coins after one day.

At 100% wear the ship must be repaired. Repairs take one day and cost one coin per four percentage points of wear, rounded up. **Upgrade** spends 18 coins and two stored lumber on reinforced planking. Free one slot permanently to reduce wear to 2% for a cog or 3% for a Snaikka. The ship stays docked during repairs, upgrades and harbor work.

## Manage a fleet and trading offices

- Select a ship in **Fleet** to assign its own route. Other ships keep sailing. For a convoy, bring idle ships to the same dock, select the leader and choose **Join convoy** beside each additional vessel.
- **Convoy route** shares each order across holds, starting with the leader. Ships sail together at the slowest speed. Take manual control, finish the crossing and choose **Split off** from the leader's Fleet view. Each ship keeps its own cargo and purchase costs.
- Open **Fleet → Offices** while docked with a warehouse, two local reputation and 12 coins. Each office manages one good. Set a reserve, a daily quantity and price limits. Each midnight the administrator earns one coin, buys toward the reserve or sells surplus, checking price limits for every unit. Change the policy remotely or pause it to stop wages.
- **Ledger** shows route results and company expenses, including rent, wages, shipbuilding, repairs and upgrades. Route profit deducts direct vessel expenses. The company total includes shared costs and harbor job income.

## Saves, settings and offline play

- Open **Game menu** beside **New Game**. There are three manual slots with one backup each and three rotating daily autosaves. **Load game** lists saved campaigns and their backups. Returning to the site starts paused when saves exist. Select a campaign and resume at your preferred speed.
- Saves use IndexedDB in the current browser and site, including the port number. **Export game** downloads the current campaign as JSON. **Import file** validates it before asking to replace the running campaign. Save to a slot to keep the imported game. New saves use version 4. Versions 1–3 load with existing rentals, cargo and routes intact. Seewind starts with no wear and one paid week after migration. Previous company costs remain in the ledger. Per-ship expense tracking starts on import.
- In **Settings**, assign a different letter or number to each pan direction and the trade shortcut.
- For offline play, run `npm run build` then `npm run preview`. Open the preview on localhost while online and let the first download finish. You can then reload the same URL offline and choose **Game menu → Load game**. Close all game tabs to let a downloaded update take effect. Development mode skips the offline cache.

## Reading prices and profit

- **Prices** shows the buy and sell price of one unit at each port on the report date. Reports from other ports can be stale.
- **Trade** is available while docked. The clock keeps running unless paused. If the total changes, review the new amount before confirming. An order either fills completely or leaves your cargo and cash unchanged.
- **Ledger** records each payment and balance. Profit on a sale deducts the cargo's average purchase cost. Rounding differences stay with the remaining cargo. Operating costs are tracked separately and start at zero.

## Time and markets

- At **1×** a day lasts 30 seconds. Choose **0.5×**, **2×** or **4×** for 60, 15 or 7.5 seconds.
- **Pause** freezes time. You can still trade, issue a sailing order or use **Advance one tick** to step through 1/30 of a day. Choose a speed to resume.
- Hiding the tab or opening **New Game**, **Game menu**, **Warehouses**, **Fleet**, **Shipyard** or **Trade route** suspends the clock. Returning or cancelling restores the previous speed and pause state.
- All markets produce and consume goods at midnight. **Stock** shows the last observed quantities and dates. Reports refresh when ships dock, at midnight where ships are present, and when offices trade. **Daily flow** shows the scheduled opening batches, then the production and consumption from the latest observed day.
- **New Game** resets the clock, ship and markets. Save first to keep the current campaign.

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
- `npm run test:e2e` starts Vite on port 5174 and checks desktop and phone layouts, camera controls, selection, WebGL fallback, trade confirmations, a complete round trip, storage, route controls, construction, shipbuilding, convoys, repair, office wages, autosave rotation and recovery.
- `npm run test:offline` builds the game, serves it on port 4174 and checks a saved crossing and the town view after a network-free reload.

For browser tests, install Chromium once with `npx playwright install chromium`
or set `CHROMIUM_PATH` to an installed Chromium-based browser. The browser and
its system libraries must be available where Playwright runs. If npm runs in a
disposable Podman container, use a Playwright image matching the version of
`@playwright/test` in the lockfile. With a launcher that supports `NODE_IMAGE`:

```sh
NODE_IMAGE=mcr.microsoft.com/playwright:v1.66.1-noble npm run test:e2e
```
