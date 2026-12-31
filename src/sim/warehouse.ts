import { availableHold } from './fleet'
import { emptyInventory, goods, type GoodId, type PortId } from '../content/firstVoyage'
import { usedSlots, type GameState } from './newGame'
import { ownedCapacity } from './town'
import type { CommandResult } from './commands'

export const capacity = 30
export const dailyRent = 2

export function storageCapacity(state: GameState, portId: PortId) {
  return ownedCapacity(state, portId) + (state.warehouses[portId]?.rented ? capacity : 0)
}

export type StorageCommand =
  | { type: 'rent' | 'release', portId: PortId }
  | { type: 'transfer', portId: PortId, direction: 'load' | 'unload', good: GoodId, quantity: number }

export function chargeRent(state: GameState, amount: number) {
  const debt = state.rentDue + amount
  const paid = Math.min(state.cash, debt)
  return {
    ...state, cash: state.cash - paid, rentDue: debt - paid,
    operatingCosts: state.operatingCosts + amount,
    spending: { ...state.spending, rent: state.spending.rent + amount },
  }
}

export function storeCargo(state: GameState, command: StorageCommand): CommandResult {
  const { portId } = command
  const { ship } = state
  if (ship.location.kind !== 'docked' || ship.location.portId !== portId) {
    return { ok: false, reason: 'Dock here to manage storage.' }
  }
  const warehouses = { ...state.warehouses }
  const depot = warehouses[portId]
  if (command.type === 'rent') {
    if (depot?.rented) return { ok: false, reason: 'Already rented here.' }
    if (state.cash < dailyRent) return { ok: false, reason: 'Cannot cover the first day of rent.' }
    warehouses[portId] = {
      rented: true, stock: depot?.stock ?? emptyInventory(ship.cargo), cost: depot?.cost ?? emptyInventory(ship.cargo),
    }
    return { ok: true, state: chargeRent({ ...state, warehouses }, dailyRent) }
  }
  if (!depot) return { ok: false, reason: 'Rent a warehouse here first.' }
  if (command.type !== 'transfer') {
    if (!depot.rented) return { ok: false, reason: 'No warehouse lease here.' }
    const owned = ownedCapacity(state, portId)
    if (usedSlots(depot.stock) > owned) return { ok: false, reason: 'Move stock out of the rented space first.' }
    if (owned) warehouses[portId] = { ...depot, rented: false }
    else delete warehouses[portId]
    return { ok: true, state: { ...state, warehouses } }
  }

  const { direction, good, quantity } = command
  const loading = direction === 'load'
  const source = loading ? depot.stock : ship.cargo
  const costs = loading ? depot.cost : ship.cargoCost
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Object.hasOwn(source, good) || source[good] < quantity) {
    return { ok: false, reason: 'Choose a whole quantity available at the source.' }
  }
  const space = loading ? availableHold(state) - usedSlots(ship.cargo) : storageCapacity(state, portId) - usedSlots(depot.stock)
  if (space < quantity * goods[good].slots) return { ok: false, reason: 'Not enough free space.' }

  const units = loading ? quantity : -quantity
  const cost = Math.round(costs[good] * quantity / source[good]) * (loading ? 1 : -1)
  warehouses[portId] = {
    ...depot,
    stock: { ...depot.stock, [good]: depot.stock[good] - units },
    cost: { ...depot.cost, [good]: depot.cost[good] - cost },
  }
  return { ok: true, state: {
    ...state, warehouses,
    ship: {
      ...ship,
      cargo: { ...ship.cargo, [good]: ship.cargo[good] + units },
      cargoCost: { ...ship.cargoCost, [good]: ship.cargoCost[good] + cost },
    },
  } }
}
