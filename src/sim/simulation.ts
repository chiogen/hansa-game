import { lanes, ticksPerDay, type GoodId, type LaneId, type PortId } from '../content/firstVoyage'
import { fleet, focus, finishOrders, payday, fleetCommand, wearPerTrip, type FleetCommand } from './fleet'
import { configureOffice, runOffices, type OfficeCommand } from './office'
import type { GameState, Vessel } from './newGame'
import { applyDirectCommand, type DirectCommand, type CommandResult } from './commands'
import { configureRoute, processStop, type RouteCommand } from './routes'
import { chargeRent, dailyRent } from './warehouse'
import { toggleWorkshop, updateMarkets, type WorkshopCommand } from './economy'
import { build, openWarehouses, type BuildCommand } from './town'

export { ticksPerDay }

export type Command = FleetCommand | OfficeCommand | DirectCommand | RouteCommand | BuildCommand | WorkshopCommand
export type GameEvent =
  | { type: 'arrival', portId: PortId }
  | { type: 'shortage', portId: PortId, good: GoodId, missing: number }

export function voyageTicks(laneId: LaneId) {
  return lanes[laneId].days * ticksPerDay
}

export { departures, type CommandResult } from './commands'

export function applyCommand(state: GameState, command: Command): CommandResult {
  if (command.type === 'selectShip' || command.type === 'joinConvoy' || command.type === 'splitConvoy' ||
      command.type === 'hireCrew' || command.type === 'yard') return fleetCommand(state, command)
  if (command.type === 'office') return configureOffice(state, command)
  if (command.type === 'startRoute' || command.type === 'pauseRoute') return configureRoute(state, command)
  if (command.type === 'toggleWorkshop') return toggleWorkshop(state, command)
  if (state.route?.active) return { ok: false, reason: 'Take manual control first.' }
  if (command.type === 'buildWarehouse' || command.type === 'build') return build(state, command)
  return applyDirectCommand(state, command)
}

export function voyageSummary(state: GameState) {
  const { voyage } = state
  if (!voyage) return null
  const sales = state.ledger.slice(voyage.ledgerStart).filter(entry => entry.shipId === state.ship.id && entry.side === 'sell' && entry.storage !== 'warehouse')
  const revenue = sales.reduce((sum, entry) => sum + entry.total, 0)
  const costOfSales = sales.reduce((sum, entry) => sum + entry.costBasis, 0)
  const expenses = state.ship.expenses - voyage.openingExpenses
  return { ...voyage, revenue, costOfSales, expenses, profit: revenue - costOfSales - expenses }
}

export function arrivalTime(state: GameState) {
  const { location } = state.ship
  if (location.kind !== 'sailing') return null
  const remaining = (location.duration ?? voyageTicks(location.laneId)) - location.elapsedTicks
  const minutes = (state.tick % ticksPerDay + remaining) * 1440 / ticksPerDay
  const iso = new Date(Date.parse(state.date) + minutes * 60_000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

function advanceVessel(vessel: Vessel, arrivals: Set<string>): Vessel {
  const { ship, route } = vessel
  const { location } = ship
  if (location.kind === 'docked') {
    if (route && !route.active && !ship.leaderId) return { ...vessel, route: { ...route, idleTicks: route.idleTicks+1 } }
    return vessel
  }
  const elapsedTicks = location.elapsedTicks+1
  if (elapsedTicks < (location.duration ?? voyageTicks(location.laneId))) {
    return { ...vessel, ship: { ...ship, location: { ...location, elapsedTicks } } }
  }
  arrivals.add(ship.id)
  return { ...vessel, ship: {
    ...ship, wear: Math.min(100, ship.wear+wearPerTrip(ship)),
    location: { kind: 'docked', portId: location.destination },
  } }
}

export function advanceTick(state: GameState): { state: GameState, events: GameEvent[] } {
  const events: GameEvent[] = []
  const arrivals = new Set<string>()
  const tick = state.tick+1
  const current = state.ship.id
  const selected = advanceVessel({ ship: state.ship, route: state.route, voyage: state.voyage }, arrivals)
  const otherShips = state.otherShips.map(v => advanceVessel(v, arrivals))
  let next: GameState = { ...state, tick, ...selected, otherShips }
  if (arrivals.has(current) && next.ship.location.kind === 'docked') {
    events.push({ type: 'arrival', portId: next.ship.location.portId })
  }
  next = finishOrders(openWarehouses(next))
  // Stable vessel order keeps payroll and competing trades independent of UI selection.
  const vessels = fleet(next)
  for (const { ship } of vessels) {
    if (ship.crew && ship.payday <= tick) next = payday(focus(next, ship.id))
  }
  next = focus(next, current)
  const midnight = tick % ticksPerDay === 0
  if (midnight) {
    const date = new Date(state.date)
    date.setUTCDate(date.getUTCDate()+1)
    next.date = date.toISOString().slice(0, 10)
    next = chargeRent(next, dailyRent * Object.values(next.warehouses).filter(depot => depot.rented).length)
    next = runOffices(updateMarkets(next, events))
  }

  for (const { ship, route } of vessels) {
    const { location } = ship
    if (location.kind !== 'docked') continue
    const { portId } = location
    if (midnight || arrivals.has(ship.id)) {
      next.reports = { ...next.reports, [portId]: {
        date: next.date, economy: next.towns[portId].economy, stock: { ...next.stocks[portId] },
      } }
    }
    if (route?.active) next = processStop(focus(next, ship.id))
  }
  return { state: focus(next, current), events }
}
