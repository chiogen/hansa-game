# Hansa Game implementation plan

**First playable goal** — Buy grain in Lübeck, sail to Rostock, sell it, and decide what to carry home. The player should be able to explain the profit, see the effect on both markets and make a different choice on the next trip.

[CONTEXT.md](CONTEXT.md) is the original idea list. This roadmap groups that work by dependency for an original Hanseatic trading game. The towns, numbers, rules and milestones below are proposed starting points. Check off a step when it works and its tests pass.

**Current status** — Steps 1–9 are implemented. The towns now support municipal production, private logging and milling, household demand, migration and construction permits. Both scenarios have automated tests covering a full unattended year. The first-time player and sandbox playtests still need human feedback. Next is [step 10](#step-10--turn-one-vessel-into-a-fleet).

| Milestone | Steps in order | Decision before expanding |
| --- | --- | --- |
| First voyage | 1. Starting scenario → 2. Clock and sailing → 3. Markets → 4. Map and HUD | Can a new player work out why their second voyage earns less? |
| Small sandbox | 5. Saves and settings → 6. Discovery and storage → 7. Automated routes | Can the player diagnose a failing route and fix it without restarting? |
| Merchant company | 8. Construction → 9. Production and population → 10. Fleets and offices → 11. Seasons | Does a winter shortage give the player a reason to invest in another ship or warehouse? |
| Regional campaign | 12. Competitors and credit → 13. Politics and public works → 14. More ports and release | Does controlling a town change the decisions the player makes at sea? |

## What makes a campaign interesting

Start as the owner of one crewed ship. Over time, the player takes responsibility for the towns that depend on their fleet. A proposed recurring decision ties trade, seasons and politics together.

> In autumn, a town asks you to keep its granary supplied through winter. You can sell your last cargo elsewhere for a better price, or deliver it here to keep your promise. Keeping the town fed earns local support. Taking on a second town may mean buying a ship or negotiating for warehouse space.

Use this **winter pledge** as a test of the whole game. Introduce it only once manual trading, storage and town consumption work. Keep pledges optional. A player who wants to run a shipping company can keep trading indefinitely.

## Platform and scope

Build a **desktop-first, single-player PWA** with TypeScript, Vite, Three.js using WebGL, and React for menus, tables and overlays. Use a fixed-angle orthographic camera with simple original models. Start with mouse and keyboard. Package for offline use when the first trading loop is stable.

This suits the existing npm project and keeps the simulation, rendering and interface in one language. Start on the main thread. Measure a busy world at 4× speed before considering a worker, WebGPU or a Rust module.

### How the parts fit together

The simulation owns the campaign. React and Three.js read the same state. A click on a harbor and a destination button both issue the same sailing order. This lets you build the trade game with buttons first and replace the map without changing the economy.

| Operation | First use | Rule to preserve |
| --- | --- | --- |
| `newGame(scenario)` | Step 1 | Each call creates independent state. Keep money, quantities and elapsed ticks as integers. |
| `applyCommand(state, command)` | Step 2 | Apply an order immediately at the current tick, including while paused. Return the result or a rejection reason. Only the simulation changes the world. |
| `advanceTick(state)` | Step 2 | Advance exactly one tick. The browser controls how often this runs. Tests can run a year without waiting for real time. |
| `quoteTrade(state, order)` | Step 3 | Preview an order without changing anything. Use the same price calculation for manual orders, routes and rivals. |
| `saveGame(state)` and `loadGame(snapshot)` | Step 5 | Restore the campaign between commands or ticks. Recreate scene objects and menus from the restored state. |

Keep the simulation independent of the currently selected town, camera position and frame rate. A ship's location is **either** docked at a port **or** traveling on a lane. The renderer interpolates between positions for smooth movement, and only the simulation can declare an arrival.

## Step 1 — Set up the smallest testable game

- [x] Convert the starter npm package to a Vite TypeScript application. Replace the placeholder test command. Add development, type-check, test and production build scripts. Use Vitest for simulation tests and Playwright for browser journeys.
- [x] Define the starting scenario in data. Start on 1 May 1370 in Lübeck with 100 coins, one fully crewed ship, 10 empty cargo slots and a known one-day lane to Rostock. Each unit takes one slot.
- [x] Give each entity a stable ID. Keep definitions such as hull capacity separate from changing values such as cargo and location.
- [x] Implement `newGame` and test that changing the ship's cargo in one game leaves another game and its scenario definition untouched.
- [x] Add a plain New Game button and a screen showing the date, cash, docked ship, cargo and both market stocks. Starting again must reset every value. Create the folders below as their first features are added.

| Folder | Responsibility |
| --- | --- |
| `src/content/` | Goods, ports, sea lanes, ships, recipes and starting scenarios |
| `src/sim/` | Plain game state, commands, clock, rules and events. No browser or drawing calls |
| `src/app/` | New game, input bindings, real-time clock driver, saves and screen selection |
| `src/world/` | Three.js scenes, camera, picking, models and paths |
| `src/ui/` | HUD, trade window, city reports, route editor and settings |
| `tests/` | Repeatable scenarios and browser journeys |

Use these proposed values for the first playtest. Both goods start with a target of 20 units and a base price of 10 coins. Give the player a dated market report for each port at the start.

| Port | Grain in stock | Grain produced / consumed per day | Lumber in stock | Lumber produced / consumed per day |
| --- | ---: | ---: | ---: | ---: |
| Lübeck | 30 | 4 / 2 | 10 | 1 / 3 |
| Rostock | 10 | 1 / 3 | 30 | 4 / 2 |

Over a two-day round trip each surplus regenerates by four units. A ship carrying ten units each way will eventually exhaust the initial opportunity. This gives the first playtest a specific question. Does the player notice when a smaller cargo makes more sense?

**Done when** a test starts the same scenario twice and gets identical state, and the browser displays that same scenario.

## Step 2 — Make time and travel predictable

- [x] Use 30 simulation ticks per day. At 1×, advance one tick per real second. Accumulate elapsed time for 0.5×, 1×, 2× and 4×. Add pause and a single-tick debug control. Pause when the tab is hidden for the first version.
- [x] Apply player commands in the order received between ticks. Each tick advances the clock, moves ships and resolves arrivals. On every 30th tick, produce goods and then consume them. Refresh local market reports, run any due route orders from step 7, then publish events to the UI. An arrival at midnight must see the new day's stock for pricing in step 3.
- [x] Represent a voyage with origin, destination, lane and progress. Validate departure, including crew and docking status. Keep the docked port ID unavailable at sea so port trades in step 3 can require a docked ship. Use straight test lanes over open water now and connected waypoints for later coastlines.
- [x] Run the journey with buttons and a progress indicator before adding the map.
- [x] Test the boundary explicitly. Depart at tick 0, reject another departure at tick 29, dock exactly once at tick 30 and allow the return trip. Confirm that switching speeds in transit preserves the distance already traveled.

**Done when** a one-day test voyage takes 60, 30, 15 and 7.5 real seconds at the four speeds. Pausing mid-voyage freezes progress. The same commands at the same ticks yield the same final state at every speed.

## Step 3 — Make a trade worth thinking about

- [x] Give each port a stock, target stock, daily output and daily consumption for each good. Use simple daily amounts until businesses and households take over. Limit consumption to available stock and record unmet demand.
- [x] For a first pricing rule, value each unit at `clamp(10 + floor((20 - stock) / 2), 3, 20)` coins. Use stock just before removing the unit or just after adding it. Charge one extra coin when the town sells. This makes reversing a trade cost one coin per unit even when the price changes.
- [x] Write one quote function for the preview and the transaction. Price each successive unit against the remaining stock. Validate the entire order again before applying it. If the quote changed, show the new total for confirmation.
- [x] Handle trades as one operation. Check ownership, location, stock, funds and cargo space before changing anything. Record quantity, payment and cost basis in a ledger. Track operating costs separately from trading profit.
- [x] Show the quantity, total, average unit price, space remaining and recent prices seen elsewhere. Date observations so the player knows how old they are.

**Worked test** — Use the starting scenario and trade after each daily update. Sail immediately after buying. Leave wages and fees at zero for this test.

| Date and port | Action | Cash afterward |
| --- | --- | ---: |
| 1 May, Lübeck | Buy 10 grain for 80 | 20 |
| 2 May, Rostock | Sell 10 grain for 130 | 150 |
| 2 May, Rostock | Buy 10 lumber for 70 | 80 |
| 3 May, Lübeck | Sell 10 lumber for 140 | 220 |

Expected profit is 120 coins with an empty hold. The generous margin makes the first test easy to read. Tune it before adding long-term progression.

**The second trip is the real test.** On 3 May, Lübeck has 24 grain left. Rostock has 16 and will have 14 by the time the ship arrives. Run both alternatives from the same 3 May state, with no extra waiting.

| Grain loaded | Purchase cost | Sale on 4 May | Profit on this leg |
| ---: | ---: | ---: | ---: |
| 10 | 110 | 100 | −10 |
| 4 | 38 | 46 | +8 |

The player should have enough information to spot the risk. Show how the next unit changes the purchase price, the destination's last observed stock and the age of that report. Keep exact future prices out of the interface. In the automated test, also buy and immediately resell four units in the same port. The town should recover all four units and the player should lose exactly four coins.

**Done when** a round trip works from the plain screen, rejected orders leave state untouched and repeated deliveries can make a once-profitable route unattractive.

## Step 4 — Put that voyage on the map

- [x] Draw a small stylized Baltic coastline, two selectable harbors and a ship. Start with simple shapes and readable labels. Add fixed-angle pan with WASD, wheel zoom, click selection and a visible route for the selected moving ship. Show destination and arrival time.
- [x] Add a destination action, a docked trade action with T as the default shortcut, and clear reasons when either action is unavailable.
- [x] Put date, pause and speed at top left. Show the focused town at top center with details and trade actions. Add population and happiness when those values have meaning. Give windows a centered title, help at top left and close at top right.
- [x] Add an arrival notice and voyage summary. Include purchase cost, revenue and eventual expenses. Keep a plain diagnostic screen available during development.

**First playtest** — Give someone the starting ship without explaining the controls. Can they find a bargain, sail, sell, understand their result and choose a return cargo? Watch what they do on the second trip. If they repeat a losing trade, ask what information they used. Fix unclear prices or controls before expanding the map. Automate the successful journey in a browser test using the same two-port scenario.

## Step 5 — Let a player keep a company

- [x] Add New Game, Load Game, manual save slots, rotating autosaves and Settings with rebindable controls. Keep the last good save if a write fails.
- [x] Store versioned snapshots in IndexedDB. Include scenario version, tick, pending orders, voyage progress, balances, inventories and ledger. Save random generator state when randomness is introduced. Rebuild derived views on load.
- [x] Add save export and import with validation. Test unsupported versions and recovery from a damaged save. Add migrations as the schema changes.
- [x] Add the PWA manifest, icons and an offline cache for the application and local game assets. Apply updates between sessions.

**Done when** the player can reload offline halfway through a voyage and reach the same result as an uninterrupted run. Verify save and load again with every later milestone.

## Step 6 — Add a third port and private storage

- [x] Create a separate three-port scenario. For example, add Wismar, which needs lumber and exports salt that Lübeck consumes. Show its location, reveal its detailed market on first arrival and allow revisits from the map.
- [x] Give the player a choice in Rostock between returning directly with lumber or taking a longer trip via Wismar and bringing salt home. Compare profit per day as well as total profit. Test both a fresh market and one flooded with lumber.
- [x] Introduce a port detail screen and a rented warehouse. Keep town inventory, private warehouse stock and ship cargo separate. Give storage a capacity and rental charge.
- [x] Support market ↔ ship and market ↔ warehouse trades, plus free ship ↔ warehouse transfers while docked. Preserve cost basis during transfers. Add a stock report across locations.

**Done when** the player can stockpile a good, return later and sell it without losing inventory or counting a transfer as income.

## Step 7 — Automate a route the player already understands

- [x] Let the player order stops and add buy, sell, load and unload actions. Support quantity limits, maximum purchase price, minimum sale price and warehouse reserves.
- [x] Evaluate price limits one unit at a time. Stop before the next unit would violate the limit, available cash, stock, space or reserve. Submit the acceptable quantity as a single trade. Keep manual orders all-or-nothing.
- [x] Have automation issue the same commands as the player. Skip an impossible action with a visible reason. Pause a route that cannot sail. Prevent repeated attempts in the same tick.
- [x] Show the last trip's result, idle time and skipped orders. Allow editing and taking manual control. Use a trade office and administrator later for standing warehouse policies.

**First route test** — Start in Lübeck with the original two-port scenario. Buy up to ten grain at a maximum of seven coins each. The ship should take four units for 26 coins and leave six slots free. In Rostock, sell at a minimum of 14 coins per unit. All four should sell for 58 coins. Return empty. Compare the ledger to the same orders entered by hand and repeat with a save midway through the voyage.

**Small sandbox playtest** — Run a route for 30 game days at 4×. Change demand at one port. Check that the player can diagnose lost profits, revise the route and resume after saving. Decide whether managing a second route sounds appealing before adding more systems.

## Step 8 — Build one walkable town

- [x] Open a discovered port as a city scene. Begin with an authored street layout, predefined frontage slots, housing, workshops, a warehouse and a shipyard. Reuse this layout for testing other ports. Generate streets and frontage slots from a town seed when adding more cities.
- [x] Track reputation per town. Award it for filling recorded shortages, capped at the outstanding need so buying back and reselling the same cargo cannot repeatedly earn credit. A first local permit unlocks warehouse construction. Display progress and the next requirement.
- [x] Add building selection, valid slot highlights, a preview facing the street, placement confirmation, material and cash checks, and a construction timer. Take lumber for the first warehouse from rented storage. Reserve the lot and deduct resources once. Activate capacity only on completion.
- [x] Animate a few pedestrians along the street graph. Stop offscreen pedestrian and model updates. Keep daily economic rules identical for all towns so moving the camera cannot affect prices.

**Done when** a warehouse started in one town finishes while the player visits another. A save taken during construction restores its remaining time. An occupied lot cannot be built on twice.

## Step 9 — Let people and businesses drive the markets

- [x] Replace daily placeholder output one good at a time. Start with a forest resource, a logging business producing logs and a sawmill turning logs into lumber for construction. Give recipes a cycle time, workers, inputs and one or two outputs.
- [x] Define where inputs come from and where output goes. Use town stock for municipal producers and private storage for player businesses. Show why a cycle stopped when workers, inputs or output space run short.
- [x] Start with fixed households and jobs. Replace flat town demand with household consumption. Give two social groups different food and luxury baskets. Show how demand, employment and wages affect the market.
- [x] Add housing capacity and derive happiness from recent supply and jobs. Update migration gradually with housing limits. Show population and happiness in the HUD and a breakdown of the latest change in the town report.
- [x] Add local permit levels for houses, workshops, warehouses and public works. Give town growth a visible benefit, such as more workers or new lots. Ensure starter towns can supply basic construction materials before the player builds anything.

**Done when** a lumber shortage can block a new building order, a shipment can resolve it and the player can see the chain of causes. Run a year without player intervention and investigate permanent shortages or runaway growth.

**Year check** — The initial shortage response left importers short roughly every other day. With larger municipal batches after an unfilled shortage, both scenarios reached 112 residents per port in 365 days. No individual shortage lasted two consecutive days and no municipal stock exceeded 60 units per good. Wismar still needed lumber on 121 days, so importing remains useful. These are starting balance values for playtesting.

## Step 10 — Turn one vessel into a fleet

- [ ] Add a second hull with different capacity, speed, crew needs, durability and cost. Add percentage wear, crew hiring and wages. Let a stranded player take a harbor job to cover a basic repair and minimum crew.
- [ ] Open the shipyard from its city model. Give it construction, repair, upgrade and order list tabs. Reuse timed construction orders from step 8. Require a local permit, materials, payment and time for a new ship. Display all requirements before confirmation.
- [ ] Prevent ships under repair or being upgraded from sailing. Try one upgrade such as reinforced planking that slows wear at the cost of cargo space. Reject it if the remaining hold would be too small for the current cargo.
- [ ] Let ships form a convoy at the same port. Use the slowest vessel's speed and respect each hull's capacity. Add individual ship and convoy assignments to routes.
- [ ] Unlock trading offices in other ports. Let an administrator manage warehouse buying, selling and reserves. Report all wages, rent, repairs and route results together.

**Done when** a second ship can be ordered, crewed, assigned, repaired and returned to service. Splitting a convoy preserves each ship's cargo and orders have a single owner.

## Step 11 — Give the seasons consequences

- [ ] Add a calendar of harvests and seasonal demand with advance forecasts. Start with one predictable autumn surplus and rising winter food consumption.
- [ ] Create a late-autumn test save with a stocked warehouse and one working route. At normal speed, a 365-day year takes just over three hours. Use this save to test seasonal choices in minutes.
- [ ] Offer one winter pledge with a named town, dates, daily food target, delivery record and stated reputation consequences. Give the player time to prepare. Count actual deliveries against the obligation and show days of supply remaining.
- [ ] Compare selling at peak prices with keeping a town supplied. Show the effect on population, local standing and next season's opportunities.

**Done when** a player can plan for winter, use storage and automated routes to honor a pledge, or decline it and remain solvent. Make sure a failed pledge is recoverable.

## Step 12 — Introduce a competitor, then credit

- [ ] Give one rival a ship, a purse and dated market reports. Start it on a fixed route using the same orders as step 7. Record what the rival paid and where its cargo went.
- [ ] Let the rival compare available voyages by expected profit per travel day after operating costs. Give it a reason to wait when every option looks bad. Test two ships reaching the same scarce stock on the same tick using a repeatable order of execution.
- [ ] Show the player recent market activity so a sudden price change has a visible cause. Tune one competitor before increasing the number of merchants.
- [ ] Add a single loan offer with principal, interest, total repayment and due date. Record each payment in the ledger. Explain the consequences of default before acceptance and offer a way to restructure a missed payment.

**Done when** the rival can close a price gap using real cargo, the player can find another profitable route, and borrowing to buy a second ship carries a visible risk. Save the day before a repayment and check that reloading never charges it twice.

## Step 13 — Turn local trust into political choices

- [ ] Separate company-wide merchant rank from local reputation. Show the next wealth and service requirements alongside the local permit rules. Preserve existing permits when introducing ranks.
- [ ] Reuse the winter pledge's objectives, deadlines and rewards for economic missions. Add a political choice such as funding a quay in one town or honoring a regional ruler's supply request in another.
- [ ] Introduce one public project with a measurable effect. For example, an expanded granary can hold a larger winter reserve. Track contributions of cash and materials, show progress and let the player see who benefits.
- [ ] Run a mayoral election in one town. Let the player inspect support by household group, stand for election, lose and try again. Give the mayor a budget and a choice of public projects.
- [ ] Add regional rulers and an election for Alderman once several towns have competing interests. Give the office a decision across ports, such as allocating emergency grain between two shortages.
- [ ] Add walls and ship defense once there is a specific threat to mitigate. Start with a forecast disruption that defenses can shorten. Decide whether deeper conflict mechanics improve the trading game after testing that event.

**Done when** a player can trace votes to past decisions, use an office to change trade or supply conditions, and continue a viable merchant career after losing office.

## Step 14 — Expand the map and prepare a release

- [ ] Add Baltic and North Sea ports in small groups. Define each port's resources, population, starting businesses, imports, exports and sea connections. Give each group a trade opportunity that the existing map lacks.
- [ ] Connect lanes through navigable waypoints. Validate that all ports are reachable, routes stay in water, each city has a shipyard and every starter business has street access. Keep generated lots stable across saves.
- [ ] Expand goods in complete chains. For example, add ore, bars and nails together with mines, metalworkers and a construction order that consumes nails. Verify a new player can obtain every required material before locking construction behind it.
- [ ] Run unattended campaigns with several starting conditions. Review market stocks, stranded vessels, failed businesses, player wealth and population over time. Profile the busiest port and the full map at 4× on the intended hardware.
- [ ] Replace temporary art and sound with original assets. Add a guided first voyage, scalable text, keyboard navigation and readable indicators that work without color. Test a fresh install and an upgrade from the previous release, including offline play.

**Done when** each new region changes a trade decision and a long campaign survives save upgrades, offline restarts and 4× play. Repeat the first playtest with someone unfamiliar with the game.

## Keep the project manageable

- **First work session** — Aim for a passing new-game test and the plain starting screen from step 1. Leave the clock, Three.js and offline support for their own steps.
- **Release checkpoints** — Stop after steps 4, 7 and 11 for a playtest. Each is a usable stopping point for a solo project. If scope gets tight, keep the small sandbox and postpone the regional campaign.
- **Regression checks** — Keep the two-port scenario even after expanding the map. Test conservation of money and cargo across transfers, allowed sources and sinks for production and expenses, nonnegative stocks, deterministic replay and save continuity.
- **Performance checks** — Measure simulation time and drawing time separately. Batch inactive city work at daily boundaries. Compare the same run with different towns in view before accepting an optimization.
- **Estimation** — Treat the checkboxes as work to estimate individually. A step such as population and production can take longer than the entire first voyage. Track implementation, debugging, art and playtesting separately through step 4. Use that record to estimate steps 5–7 before committing to a date for the sandbox.
