import { goods, hulls, type GoodId, type Inventory, type PortId, type Scenario } from '../content/firstVoyage'

export interface GameState {
  scenarioId: string
  tick: number
  date: string
  cash: number
  ship: Scenario['ship'] & { crew: number }
  knownLanes: Array<Scenario['knownLanes'][number]>
  stocks: Record<PortId, Inventory>
  reports: Record<PortId, { date: string, stock: Inventory }>
}

export function newGame(scenario: Scenario): GameState {
  const { id, startDate, cash, ship, knownLanes, stocks } = structuredClone(scenario)

  // A report remembers what the merchant saw, even when the market changes.
  const reports = {} as GameState['reports']
  for (const port of Object.keys(stocks) as PortId[]) {
    reports[port] = { date: startDate, stock: { ...stocks[port] } }
  }

  return {
    scenarioId: id,
    tick: 0,
    date: startDate,
    cash,
    ship: { ...ship, crew: hulls[ship.hullId].requiredCrew },
    knownLanes: [...knownLanes],
    stocks,
    reports,
  }
}

export function usedSlots(cargo: Inventory): number {
  return (Object.keys(goods) as GoodId[]).reduce(
    (total, id) => total + goods[id].slots * cargo[id], 0,
  )
}
