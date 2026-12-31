import { z } from 'zod'
import { goodIds, hulls, lanes, portIds, scenarios } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
import { validStops } from '../sim/routes'
import { ticksPerDay, voyageTicks } from '../sim/simulation'
import { storageCapacity } from '../sim/warehouse'
import { housing, initialTowns, ownedCapacity } from '../sim/town'
import { buildings, lotIds, plans } from '../content/town'
import { forestLimit } from '../content/economy'
import type { Speed } from './clock'

const count = z.int().nonnegative()
const date = z.iso.date()
const port = z.enum(['lubeck', 'rostock', 'wismar'])
const lane = z.enum(['lubeckRostock', 'lubeckWismar', 'wismarRostock'])
const good = z.enum(['grain', 'lumber', 'salt', 'logs', 'cloth'])
const inventory = z.partialRecord(good, count)
const location = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('docked'), portId: port }),
  z.object({ kind: z.literal('sailing'), origin: port, destination: port, laneId: lane, elapsedTicks: count }),
])
const stop = z.object({
  portId: port,
  actions: z.array(z.object({
    kind: z.enum(['buy', 'sell', 'load', 'unload']), good, quantity: count.positive(), limit: count,
  })).max(20),
})
const legacyGame = z.object({
  scenarioId: z.enum(['first-voyage', 'coastal-trade']), tick: count, date, cash: count,
  ship: z.object({
    id: z.literal('seewind'), name: z.string().min(1).max(64), hullId: z.literal('cog'),
    location, crew: count, cargo: inventory, cargoCost: inventory,
  }),
  knownLanes: z.array(lane), stocks: z.partialRecord(port, inventory), unmetDemand: z.partialRecord(port, inventory),
  reports: z.partialRecord(port, z.object({ date, stock: inventory })),
  warehouses: z.partialRecord(port, z.object({ stock: inventory, cost: inventory })),
  rentDue: count, operatingCosts: count,
  ledger: z.array(z.object({
    date, tick: count, shipId: z.literal('seewind'), portId: port, good, quantity: count.positive(),
    storage: z.enum(['ship', 'warehouse']).optional(), side: z.enum(['buy', 'sell']),
    total: count, costBasis: count, cashAfter: count,
  })),
  voyage: z.object({
    origin: port, destination: port, departureDate: date, cargoCost: count, ledgerStart: count, openingExpenses: count,
  }).optional(),
  route: z.object({
    stops: z.array(stop).min(2).max(20), active: z.boolean(), next: count, lastTick: count,
    started: count, ledgerStart: count, expenses: count, idleTicks: count,
    notices: z.array(z.string().max(250)).max(12),
    lastTrip: z.object({ revenue: count, profit: z.int(), ticks: count.positive() }).optional(),
  }).optional(),
})

const secondGame = legacyGame.extend({
  towns: z.partialRecord(port, z.object({
    reputation: count,
    sites: z.partialRecord(z.enum(lotIds), count),
  })),
  warehouses: z.partialRecord(port, z.object({ rented: z.boolean(), stock: inventory, cost: inventory })),
})

const percent = count.max(100)
const lot = z.enum(lotIds)
const economy = z.object({
  population: count.min(20), beds: count.min(112), happiness: percent, forest: count.max(forestLimit),
  workers: count, employed: count, wages: count, payroll: count, residents: count, merchants: count,
  laborBasket: inventory, merchantBasket: inventory, produced: inventory, consumed: inventory, missing: inventory,
  supply: percent, employment: percent, amenities: count, change: z.int().min(-100).max(100),
  migration: z.int().min(-1).max(1),
  cycles: z.array(z.object({
    name: z.string().max(40), lot: lot.optional(), workers: count, days: count.positive(),
    recipe: z.string().max(100), status: z.string().max(100),
  })).max(10),
})
const gameSchema = secondGame.extend({
  towns: z.partialRecord(port, z.object({
    reputation: count, economy,
    sites: z.partialRecord(lot, z.object({
      kind: z.enum(buildings), start: count, paused: z.boolean(), worked: count.max(1),
    })),
  })),
  reports: z.partialRecord(port, z.object({ date, stock: inventory, economy })),
})

export interface Snapshot {
  version: 3
  scenarioVersion: 1
  savedAt: string
  speed: Speed
  fraction: number
  game: GameState
}

const envelope = z.object({
  version: z.literal(3), scenarioVersion: z.literal(1), savedAt: z.iso.datetime(),
  speed: z.literal([0.5, 1, 2, 4]), fraction: z.number().min(0).lt(1), game: gameSchema,
})

function consistent(game: GameState) {
  const scenario = scenarios[game.scenarioId]
  const { ship, route, voyage, ledger } = game
  const { location } = ship
  const towns = portIds(scenario.stocks)
  const goods = goodIds(scenario.ship.cargo)
  const inventories = [ship.cargo, ship.cargoCost, ...Object.values(game.stocks), ...Object.values(game.unmetDemand)]
  if (game.tick > 90_000_000 || new Date(Date.parse(scenario.startDate) + Math.floor(game.tick / ticksPerDay) * 86400000)
    .toISOString().slice(0, 10) !== game.date) return false
  if (game.knownLanes.join() !== scenario.knownLanes.join() || usedSlots(ship.cargo) > hulls[ship.hullId].capacity) return false
  if (towns.some(id => !game.stocks[id] || !game.unmetDemand[id]) ||
      Object.keys(game.stocks).length !== towns.length || Object.keys(game.unmetDemand).length !== towns.length ||
      !game.reports.lubeck || !game.reports.rostock) return false
  function checkEconomy(day: GameState['towns'][string]['economy']) {
    inventories.push(day.laborBasket, day.merchantBasket, day.produced, day.consumed, day.missing)
    return day.employed <= day.workers && day.residents + day.merchants + day.migration === day.population
  }
  for (const id of portIds(game.reports)) {
    if (!towns.includes(id) || game.reports[id].date > game.date || !checkEconomy(game.reports[id].economy)) return false
    inventories.push(game.reports[id].stock)
  }
  if (Object.keys(game.towns).length !== towns.length) return false
  for (const id of towns) {
    const town = game.towns[id]
    if (!town || (town.reputation && !game.reports[id])) return false
    const sites = Object.values(town.sites)
    if (sites.some(site => town.reputation < plans[site.kind].reputation || site.start > game.tick ||
        (site.kind !== 'sawmill' && site.worked !== 0))) return false
    if (!checkEconomy(town.economy) || town.economy.population > housing(town, game.tick)) return false
    if (ownedCapacity(game, id) && !game.warehouses[id]) return false
  }
  for (const id of portIds(game.warehouses)) {
    const depot = game.warehouses[id]!
    if (!game.reports[id] || !storageCapacity(game, id) || usedSlots(depot.stock) > storageCapacity(game, id)) return false
    inventories.push(depot.stock, depot.cost)
  }
  if (!inventories.every(inv => goods.every(id => Object.hasOwn(inv, id)) && Object.keys(inv).length === goods.length)) return false
  if (ledger.some(entry => entry.tick > game.tick || !game.reports[entry.portId] || !goods.includes(entry.good))) return false
  if (voyage && (voyage.ledgerStart > ledger.length || !towns.includes(voyage.origin) ||
      !towns.includes(voyage.destination) || voyage.openingExpenses > game.operatingCosts)) return false
  if (location.kind === 'sailing') {
    const ends: readonly string[] = lanes[location.laneId].ports
    if (!game.knownLanes.includes(location.laneId) || location.elapsedTicks >= voyageTicks(location.laneId) ||
        location.origin === location.destination || !ends.includes(location.origin) || !ends.includes(location.destination) ||
        voyage?.destination !== location.destination || voyage.origin !== location.origin) return false
  } else if (!game.reports[location.portId] || (voyage && voyage.destination !== location.portId)) return false
  if (route && (!validStops(game, route.stops) || route.next >= route.stops.length || route.lastTick > game.tick ||
      route.ledgerStart > ledger.length || route.started > route.lastTick || route.idleTicks > game.tick ||
      route.expenses > game.operatingCosts ||
      (route.active && (location.kind !== 'sailing' || route.stops[route.next].portId !== location.destination)))) return false
  return true
}

export function readSnapshot(input: unknown): Snapshot {
  if (input && typeof input === 'object' && 'version' in input &&
      ((input.version !== 1 && input.version !== 2 && input.version !== 3) || !('scenarioVersion' in input) || input.scenarioVersion !== 1)) {
    throw new Error('Unsupported save version. Choose another save or backup.')
  }
  // The first two formats share the original inventories. Only version 2
  // has construction sites, all of which are warehouses.
  if (input && typeof input === 'object' && 'version' in input && (input.version === 1 || input.version === 2)) {
    const old = input.version === 1
      ? envelope.extend({ version: z.literal(1), game: legacyGame }).safeParse(input)
      : envelope.extend({ version: z.literal(2), game: secondGame }).safeParse(input)
    if (old.success) {
      const { game } = old.data
      const expand = (inv: Record<string, number>, amount = 0) => ({ ...inv, logs: amount, cloth: amount })
      const stocks = Object.fromEntries(Object.entries(game.stocks).map(([id, stock]) => [id, expand(stock, 12)]))
      const towns = initialTowns(stocks)
      if ('towns' in game) {
        for (const [id, oldTown] of Object.entries(game.towns)) {
          if (!towns[id]) continue
          towns[id].reputation = oldTown.reputation
          for (const key of lotIds) {
            const start = oldTown.sites[key]
            if (start !== undefined) towns[id].sites[key] = { start, kind: 'warehouse', paused: false, worked: 0 }
          }
        }
      }
      const warehouses = Object.fromEntries(Object.entries(game.warehouses).map(([id, depot]) => [id, {
        rented: 'rented' in depot ? depot.rented : true, stock: expand(depot.stock), cost: expand(depot.cost),
      }]))
      const reports = Object.fromEntries(Object.entries(game.reports).map(([id, report]) => [id, {
        ...report, stock: expand(report.stock, 12), economy: towns[id]?.economy,
      }]))
      const unmetDemand = Object.fromEntries(Object.entries(game.unmetDemand).map(([id, need]) => [id, expand(need)]))
      const ship = { ...game.ship, cargo: expand(game.ship.cargo), cargoCost: expand(game.ship.cargoCost) }
      input = { ...old.data, version: 3, game: { ...game, ship, towns, stocks, reports, warehouses, unmetDemand } }
    }
  }
  const parsed = envelope.safeParse(input)
  if (!parsed.success || !consistent(parsed.data.game)) {
    throw new Error('Damaged or incomplete save. Choose another slot or backup.')
  }
  return parsed.data
}

export function snapshot(game: GameState, speed: Speed, fraction: number): Snapshot {
  return readSnapshot({
    version: 3, scenarioVersion: 1, savedAt: new Date().toISOString(), game, speed, fraction,
  })
}
