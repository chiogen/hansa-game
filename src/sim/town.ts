import { emptyInventory, portIds, ticksPerDay, type PortId } from '../content/firstVoyage'
import { lots, lotIds, warehousePlan as plan, type LotId } from '../content/town'
import type { CommandResult } from './commands'
import type { GameState } from './newGame'

export const buildTicks = plan.days * ticksPerDay
export type BuildCommand = { type: 'buildWarehouse', portId: PortId, lot: LotId }
export interface Town {
  reputation: number
  // Completed warehouses retain their lots. Completion is derived from game time.
  sites: Partial<Record<LotId, number>>
}

export function initialTowns(stocks: GameState['stocks']): GameState['towns'] {
  return Object.fromEntries(portIds(stocks).map(id => [id, { reputation: 0, sites: {} }]))
}

export function ownedCapacity(game: GameState, portId: PortId) {
  const starts = Object.values(game.towns[portId].sites)
  return starts.filter(start => game.tick >= start + buildTicks).length * plan.slots
}

export function buildProblem(game: GameState, portId: PortId, lot: LotId) {
  if (!game.reports[portId]) return 'Visit this port first.'
  const town = game.towns[portId]
  if (!Object.hasOwn(lots, lot) || town.sites[lot] !== undefined) return 'Choose a vacant lot.'
  if (town.reputation < plan.reputation) return 'Earn the local warehouse permit first.'
  const { location } = game.ship
  if (location.kind !== 'docked' || location.portId !== portId) return 'Dock here to order construction.'
  const depot = game.warehouses[portId]
  if (!depot) return 'Rent a warehouse here to store the lumber.'
  if (depot.stock.lumber < plan.lumber) return 'Store ' + plan.lumber + ' lumber here first.'
  if (game.cash < plan.coins) return 'You need ' + plan.coins + ' coins for construction.'
}

export function buildWarehouse(game: GameState, { portId, lot }: BuildCommand): CommandResult {
  const reason = buildProblem(game, portId, lot)
  if (reason) return { ok: false, reason }
  const depot = game.warehouses[portId]!
  const town = game.towns[portId]
  const basis = Math.round(depot.cost.lumber * plan.lumber / depot.stock.lumber)
  const stock = { ...depot.stock, lumber: depot.stock.lumber - plan.lumber }
  const cost = { ...depot.cost, lumber: depot.cost.lumber - basis }
  return { ok: true, state: {
    ...game,
    cash: game.cash - plan.coins,
    operatingCosts: game.operatingCosts + plan.coins + basis,
    warehouses: { ...game.warehouses, [portId]: { ...depot, stock, cost } },
    towns: { ...game.towns, [portId]: { ...town, sites: { ...town.sites, [lot]: game.tick } } },
  } }
}

// A player may end the lease before the first warehouse is ready. In that case
// restore local storage on the exact completion tick, before arrival orders.
export function openWarehouses(game: GameState) {
  for (const id of portIds(game.towns)) {
    if (game.warehouses[id] || !lotIds.some(lot => game.towns[id].sites[lot] === game.tick - buildTicks)) continue
    const cargo = game.ship.cargo
    game = { ...game, warehouses: { ...game.warehouses, [id]: {
      rented: false, stock: emptyInventory(cargo), cost: emptyInventory(cargo),
    } } }
  }
  return game
}
