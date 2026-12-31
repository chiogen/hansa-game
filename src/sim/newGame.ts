import { goods, hulls, type GoodId, type Inventory, type LaneId, type PortId, type Scenario } from '../content/firstVoyage'
import type { TradeEntry } from './trade'

export type ShipLocation =
  | { kind: 'docked', portId: PortId }
  | { kind: 'sailing', laneId: LaneId, origin: PortId, destination: PortId, elapsedTicks: number }

export interface GameState {
  scenarioId: string
  tick: number
  date: string
  cash: number
  ship: Omit<Scenario['ship'], 'portId'> & { crew: number, location: ShipLocation, cargoCost: Inventory }
  knownLanes: LaneId[]
  stocks: Record<PortId, Inventory>
  unmetDemand: Record<PortId, Inventory>
  reports: Record<PortId, { date: string, stock: Inventory }>
  ledger: TradeEntry[]
  operatingCosts: number
  voyage?: {
    origin: PortId
    destination: PortId
    departureDate: string
    cargoCost: number
    ledgerStart: number
    openingExpenses: number
  }
}

export function newGame(scenario: Scenario): GameState {
  const { id, startDate, cash, ship: { portId, ...ship }, knownLanes, stocks } = structuredClone(scenario)

  // A report remembers what the merchant saw, even when the market changes.
  const reports = {} as GameState['reports']
  const unmetDemand = {} as GameState['unmetDemand']
  for (const port of Object.keys(stocks) as PortId[]) {
    reports[port] = { date: startDate, stock: { ...stocks[port] } }
    unmetDemand[port] = { grain: 0, lumber: 0 }
  }

  return {
    scenarioId: id,
    tick: 0,
    date: startDate,
    cash,
    ship: {
      ...ship, crew: hulls[ship.hullId].requiredCrew, location: { kind: 'docked', portId },
      cargoCost: { grain: 0, lumber: 0 },
    },
    knownLanes: [...knownLanes],
    stocks,
    unmetDemand,
    reports,
    ledger: [],
    operatingCosts: 0,
  }
}

export function usedSlots(cargo: Inventory): number {
  return (Object.keys(goods) as GoodId[]).reduce(
    (total, id) => total + goods[id].slots * cargo[id], 0,
  )
}
