import { hulls, lanes, type LaneId, type PortId } from '../content/firstVoyage'
import type { GameState, ShipLocation } from './newGame'
import { executeTrade, type TradeCommand } from './trade'
import { storeCargo, type StorageCommand } from './warehouse'

export type DirectCommand = { type: 'sail', destination: PortId } | TradeCommand | StorageCommand

export function departures(state: GameState): { laneId: LaneId, destination: PortId }[] {
  const { location } = state.ship
  if (location.kind !== 'docked') return []

  return state.knownLanes.flatMap(laneId => {
    const endpoints: readonly PortId[] = lanes[laneId].ports
    const destination = endpoints.find(port => port !== location.portId)
    if (!destination || !endpoints.includes(location.portId)) return []
    return [{ laneId, destination }]
  })
}

export type CommandResult = { ok: true, state: GameState } | { ok: false, reason: string }

export function applyDirectCommand(state: GameState, command: DirectCommand): CommandResult {
  if (command.type === 'trade') return executeTrade(state, command)
  if (command.type !== 'sail') return storeCargo(state, command)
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
