import { ticksPerDay, emptyInventory, goodIds, goods, hulls, type Inventory, type LaneId, type PortId, type Scenario } from '../content/firstVoyage'
import { initialCompany, type Company } from './fleet'
import { initialTowns, type Town } from './town'
import type { Economy } from './economy'
import type { RouteState } from './routes'
import type { TradeEntry } from './trade'

export type ShipLocation =
  | { kind: 'docked', portId: PortId }
  | { kind: 'sailing', laneId: LaneId, origin: PortId, destination: PortId, elapsedTicks: number, duration?: number }

export interface Ship extends Omit<Scenario['ship'], 'portId'> {
  crew: number
  location: ShipLocation
  cargoCost: Inventory
  wear: number
  reinforced: boolean
  leaderId?: string
  payday: number
  expenses: number
}

// The selected vessel and the rest of the fleet use the same record. Switching
// selection moves the entire record, including its route and voyage history.
export interface Vessel {
  ship: Ship
  route?: RouteState
  voyage?: {
    origin: PortId
    destination: PortId
    departureDate: string
    cargoCost: number
    ledgerStart: number
    openingExpenses: number
  }
}

export interface GameState extends Vessel, Company {
  scenarioId: string
  tick: number
  date: string
  cash: number
  operatingCosts: number
  knownLanes: LaneId[]
  stocks: Record<string, Inventory>
  unmetDemand: Record<string, Inventory>
  reports: Record<string, { date: string, economy: Economy, stock: Inventory }>
  ledger: TradeEntry[]
  towns: Record<string, Town>
  warehouses: Partial<Record<PortId, { rented: boolean, stock: Inventory, cost: Inventory }>>
  rentDue: number
}

export function newGame(scenario: Scenario): GameState {
  const { id, startDate, cash, ship: { portId, ...ship }, knownLanes, stocks } = structuredClone(scenario)

  // A report remembers what the merchant saw, even when the market changes.
  const towns = initialTowns(stocks)
  const reports = {} as GameState['reports']
  const unmetDemand = {} as GameState['unmetDemand']
  for (const port of Object.keys(stocks) as PortId[]) {
    if (port !== 'wismar') reports[port] = { date: startDate, economy: towns[port].economy, stock: { ...stocks[port] } }
    unmetDemand[port] = emptyInventory(ship.cargo)
  }

  return {
    ...initialCompany(),
    scenarioId: id,
    tick: 0,
    date: startDate,
    cash,
    ship: {
      ...ship, wear: 0, reinforced: false, payday: ticksPerDay * 7, expenses: 0, crew: hulls[ship.hullId].requiredCrew, location: { kind: 'docked', portId },
      cargoCost: emptyInventory(ship.cargo),
    },
    knownLanes: [...knownLanes],
    stocks,
    unmetDemand,
    reports,
    ledger: [],
    warehouses: {},
    towns,
    rentDue: 0,
    operatingCosts: 0,
  }
}

export function usedSlots(cargo: Inventory): number {
  return goodIds(cargo).reduce(
    (total, id) => total + goods[id].slots * cargo[id], 0,
  )
}


export function holdSize(ship: Ship) {
  return hulls[ship.hullId].capacity - Number(ship.reinforced)
}
