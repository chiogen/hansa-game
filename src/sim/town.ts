import { emptyInventory, portIds, ticksPerDay, type PortId } from '../content/firstVoyage'
import { lots, lotPopulation, plans, type Building, type LotId } from '../content/town'
import type { CommandResult } from './commands'
import type { GameState } from './newGame'
import { initialEconomy, type Economy } from './economy'

export type BuildCommand =
  | { type: 'buildWarehouse', portId: PortId, lot: LotId }
  | { type: 'build', portId: PortId, lot: LotId, kind: Building }

export interface Site {
  kind: Building
  start: number
  worked: number
  paused: boolean
}

export interface Town {
  reputation: number
  sites: Partial<Record<LotId, Site>>
  economy: Economy
}

export function initialTowns(stocks: GameState['stocks']): GameState['towns'] {
  return Object.fromEntries(portIds(stocks).map(id => [id, {
    reputation: 0, sites: {}, economy: initialEconomy(id, stocks[id]),
  }]))
}

export function completionTick(start: number, days: number) {
  return start + days * ticksPerDay
}

export function finishTick(site: Site) {
  return completionTick(site.start, plans[site.kind].days)
}

export function countBuilt(town: Town, tick: number, kind: Building) {
  return Object.values(town.sites).filter(site => site.kind === kind && tick >= finishTick(site)).length
}

export function housing(town: Town, tick: number) {
  return 112 + countBuilt(town, tick, 'house') * plans.house.beds
}

export function ownedCapacity(game: GameState, portId: PortId) {
  return countBuilt(game.towns[portId], game.tick, 'warehouse') * plans.warehouse.slots
}

export function buildProblem(game: GameState, portId: PortId, lot: LotId, kind: Building) {
  if (!game.reports[portId]) return 'Visit this port first.'
  const town = game.towns[portId]
  if (!Object.hasOwn(lots, lot) || town.sites[lot]) return 'Choose a vacant lot.'
  if (town.economy.population < lotPopulation[lot]) return 'This lot needs more residents.'
  if (!Object.hasOwn(plans, kind)) return 'Choose a building.'
  const plan = plans[kind]
  if (town.reputation < plan.reputation) return 'Earn the local permit first.'
  const { location } = game.ship
  if (location.kind !== 'docked' || location.portId !== portId) return 'Dock here to order construction.'
  const depot = game.warehouses[portId]
  if (!depot) return 'Rent a warehouse here to store the lumber.'
  if (depot.stock.lumber < plan.lumber) return 'Store ' + (plan.lumber - depot.stock.lumber) + ' more lumber here. Buy locally or unload a shipment.'
  if (game.cash < plan.coins) return 'You need ' + plan.coins + ' coins for construction.'
}

// Town and shipyard projects draw from the same local materials at average cost.
export function consumeLumber(game: GameState, portId: PortId, quantity: number) {
  if (!quantity) return { warehouses: game.warehouses, basis: 0 }
  const depot = game.warehouses[portId]!
  const basis = Math.round(depot.cost.lumber * quantity / depot.stock.lumber)
  const stock = { ...depot.stock, lumber: depot.stock.lumber - quantity }
  const cost = { ...depot.cost, lumber: depot.cost.lumber - basis }
  return { warehouses: { ...game.warehouses, [portId]: { ...depot, stock, cost } }, basis }
}

export function build(game: GameState, command: BuildCommand): CommandResult {
  const { portId, lot } = command
  const kind = command.type === 'buildWarehouse' ? 'warehouse' : command.kind
  const reason = buildProblem(game, portId, lot, kind)
  if (reason) return { ok: false, reason }
  const plan = plans[kind]
  const town = game.towns[portId]
  const { warehouses, basis } = consumeLumber(game, portId, plan.lumber)
  const site = { kind, start: game.tick, worked: 0, paused: false }
  return { ok: true, state: {
    ...game,
    cash: game.cash - plan.coins,
    operatingCosts: game.operatingCosts + plan.coins + basis,
    warehouses,
    towns: { ...game.towns, [portId]: { ...town, sites: { ...town.sites, [lot]: site } } },
  } }
}

export function openWarehouses(game: GameState) {
  for (const id of portIds(game.towns)) {
    if (game.warehouses[id] || !Object.values(game.towns[id].sites)
      .some(site => site.kind === 'warehouse' && finishTick(site) === game.tick)) continue
    const cargo = game.ship.cargo
    game = { ...game, warehouses: { ...game.warehouses, [id]: {
      rented: false, stock: emptyInventory(cargo), cost: emptyInventory(cargo),
    } } }
  }
  return game
}
