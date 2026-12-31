import { goods, hulls, lanes, ports, type GoodId, type LaneId, type PortId } from '../content/firstVoyage'
import type { GameState, ShipLocation } from './newGame'
import { executeTrade, type TradeCommand } from './trade'

export const ticksPerDay = 30

export type Command = { type: 'sail', destination: PortId } | TradeCommand
export type GameEvent =
  | { type: 'arrival', portId: PortId }
  | { type: 'shortage', portId: PortId, good: GoodId, missing: number }

export function voyageTicks(laneId: LaneId) {
  return lanes[laneId].days * ticksPerDay
}

export function departures(state: GameState): { laneId: LaneId, destination: PortId }[] {
  const { location } = state.ship
  if (location.kind !== 'docked') return []

  return state.knownLanes.flatMap(laneId => {
    const endpoints = lanes[laneId].ports
    const destination = endpoints.find(port => port !== location.portId)
    if (!destination || !endpoints.includes(location.portId)) return []
    return [{ laneId, destination }]
  })
}

export type CommandResult = { ok: true, state: GameState } | { ok: false, reason: string }

export function applyCommand(state: GameState, command: Command): CommandResult {
  if (command.type === 'trade') return executeTrade(state, command)
  const { ship } = state
  if (ship.location.kind !== 'docked') return { ok: false, reason: 'Already at sea.' }
  if (ship.crew < hulls[ship.hullId].requiredCrew) {
    return { ok: false, reason: 'Hire a full crew before sailing.' }
  }
  const route = departures(state).find(route => route.destination === command.destination)
  if (!route) return { ok: false, reason: 'No known lane to that port.' }

  const location: ShipLocation = {
    kind: 'sailing',
    origin: ship.location.portId,
    ...route,
    elapsedTicks: 0,
  }
  const voyage = {
    origin: location.origin, destination: location.destination, departureDate: state.date,
    cargoCost: Object.values(ship.cargoCost).reduce((sum, cost) => sum + cost, 0),
    ledgerStart: state.ledger.length, openingExpenses: state.operatingCosts,
  }
  return { ok: true, state: { ...state, voyage, ship: { ...ship, location } } }
}

export function voyageSummary(state: GameState) {
  const { voyage } = state
  if (!voyage) return null
  const sales = state.ledger.slice(voyage.ledgerStart).filter(entry => entry.side === 'sell')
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
    for (const good of Object.keys(goods) as GoodId[]) {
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
  const next = { ...state, tick, ship: { ...state.ship, location } }

  if (tick % ticksPerDay === 0) {
    const date = new Date(state.date)
    date.setUTCDate(date.getUTCDate() + 1)
    next.date = date.toISOString().slice(0, 10)
    Object.assign(next, updateMarkets(state, events))
  }

  // Even a midnight arrival observes the updated market. Remote reports stay dated.
  if (location.kind === 'docked' && (next.date !== state.date || state.ship.location.kind === 'sailing')) {
    const { portId } = location
    next.reports = {
      ...state.reports,
      [portId]: { date: next.date, stock: { ...next.stocks[portId] } },
    }
  }

  return { state: next, events }
}
