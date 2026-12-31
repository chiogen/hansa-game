import { goodIds, lanes, ports, ticksPerDay, type GoodId, type LaneId, type PortId } from '../content/firstVoyage'
import type { GameState, ShipLocation } from './newGame'
import { applyDirectCommand, type DirectCommand, type CommandResult } from './commands'
import { configureRoute, processStop, type RouteCommand } from './routes'
import { chargeRent, dailyRent } from './warehouse'
import { buildWarehouse, openWarehouses, type BuildCommand } from './town'

export { ticksPerDay }

export type Command = DirectCommand | RouteCommand | BuildCommand
export type GameEvent =
  | { type: 'arrival', portId: PortId }
  | { type: 'shortage', portId: PortId, good: GoodId, missing: number }

export function voyageTicks(laneId: LaneId) {
  return lanes[laneId].days * ticksPerDay
}

export { departures, type CommandResult } from './commands'

export function applyCommand(state: GameState, command: Command): CommandResult {
  if (command.type === 'startRoute' || command.type === 'pauseRoute') return configureRoute(state, command)
  if (state.route?.active) return { ok: false, reason: 'Take manual control first.' }
  if (command.type === 'buildWarehouse') return buildWarehouse(state, command)
  return applyDirectCommand(state, command)
}

export function voyageSummary(state: GameState) {
  const { voyage } = state
  if (!voyage) return null
  const sales = state.ledger.slice(voyage.ledgerStart).filter(entry => entry.side === 'sell' && entry.storage !== 'warehouse')
  const revenue = sales.reduce((sum, entry) => sum + entry.total, 0)
  const costOfSales = sales.reduce((sum, entry) => sum + entry.costBasis, 0)
  const expenses = state.operatingCosts - voyage.openingExpenses
  return { ...voyage, revenue, costOfSales, expenses, profit: revenue - costOfSales - expenses }
}

export function arrivalTime(state: GameState) {
  const { location } = state.ship
  if (location.kind !== 'sailing') return null
  const remaining = voyageTicks(location.laneId) - location.elapsedTicks
  const minutes = (state.tick % ticksPerDay + remaining) * 1440 / ticksPerDay
  const iso = new Date(Date.parse(state.date) + minutes * 60_000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

function moveShip(location: ShipLocation, events: GameEvent[]): ShipLocation {
  if (location.kind === 'docked') return location
  const elapsedTicks = location.elapsedTicks + 1
  if (elapsedTicks < voyageTicks(location.laneId)) return { ...location, elapsedTicks }

  events.push({ type: 'arrival', portId: location.destination })
  return { kind: 'docked', portId: location.destination }
}

function updateMarkets(state: GameState, events: GameEvent[]) {
  const next = structuredClone(state.stocks)
  const unmetDemand = structuredClone(state.unmetDemand)
  for (const portId of Object.keys(next) as PortId[]) {
    const port = ports[portId]
    for (const good of goodIds(next[portId])) {
      const available = next[portId][good] + port.production[good]
      const balance = available - port.consumption[good]
      next[portId][good] = Math.max(0, balance)
      unmetDemand[portId][good] = Math.max(0, -balance)
      if (balance < 0) events.push({ type: 'shortage', portId, good, missing: -balance })
    }
  }
  return { stocks: next, unmetDemand }
}

export function advanceTick(state: GameState): { state: GameState, events: GameEvent[] } {
  const events: GameEvent[] = []
  const tick = state.tick + 1
  const location = moveShip(state.ship.location, events)
  let next = { ...state, tick, ship: { ...state.ship, location } }

  if (tick % ticksPerDay === 0) {
    const date = new Date(state.date)
    date.setUTCDate(date.getUTCDate() + 1)
    next.date = date.toISOString().slice(0, 10)
    Object.assign(next, updateMarkets(state, events))
    next = chargeRent(next, dailyRent * Object.values(next.warehouses).filter(depot => depot.rented).length)
  }

  // Even a midnight arrival observes the updated market. Remote reports stay dated.
  if (location.kind === 'docked' && (next.date !== state.date || state.ship.location.kind === 'sailing')) {
    const { portId } = location
    next.reports = {
      ...state.reports,
      [portId]: { date: next.date, stock: { ...next.stocks[portId] } },
    }
  }

  next = openWarehouses(next)
  if (state.route && !state.route.active && state.ship.location.kind === 'docked') {
    next.route = { ...state.route, idleTicks: state.route.idleTicks + 1 }
  }
  if (next.route?.active && location.kind === 'docked') next = processStop(next)
  return { state: next, events }
}
