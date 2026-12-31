import { availableHold } from './fleet'
import { goods, type GoodId, type PortId } from '../content/firstVoyage'
import { usedSlots, type GameState } from './newGame'
import { storageCapacity, chargeRent } from './warehouse'
import type { CommandResult } from './commands'

export interface TradeOrder {
  storage?: 'warehouse' | 'ship'
  shipId: string
  portId: PortId
  side: 'buy' | 'sell'
  good: GoodId
  quantity: number
}

export interface TradeCommand {
  type: 'trade'
  order: TradeOrder
  expectedTotal: number
}

export interface TradeEntry extends TradeOrder {
  date: string
  tick: number
  total: number
  costBasis: number
  cashAfter: number
}

type TradeQuote =
  | { ok: false, reason: string }
  | { ok: true, total: number, costBasis: number, freeSlots: number, nextPrice: number | null }

// The town prices the unit at the higher of the two stock levels on either
// side of the transfer. Buying it back from the town adds a one-coin spread.
export function unitPrice(good: GoodId, stock: number, side: TradeOrder['side']) {
  const { basePrice, targetStock } = goods[good]
  const pricedStock = side === 'buy' ? stock : stock + 1
  const value = basePrice + Math.floor((targetStock - pricedStock) / 2)
  return Math.min(20, Math.max(3, value)) + (side === 'buy' ? 1 : 0)
}

export function quoteTrade(state: GameState, order: TradeOrder): TradeQuote {
  return quote(state, order, false)
}

function quote(state: GameState, order: TradeOrder, office: boolean): TradeQuote {
  const { ship } = state
  const { shipId, portId, good, side, quantity } = order
  if (shipId !== (office ? 'office-' + portId : ship.id)) return { ok: false, reason: 'Select your own ship.' }
  if (!office && (ship.location.kind !== 'docked' || ship.location.portId !== portId)) {
    return { ok: false, reason: 'Dock at this port to trade.' }
  }
  if (!Object.hasOwn(ship.cargo, good) || (side !== 'buy' && side !== 'sell')) {
    return { ok: false, reason: 'Unknown good or trade action.' }
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: 'Enter a positive whole quantity.' }
  }

  const buying = side === 'buy'
  const stock = state.stocks[portId][good]
  const depot = order.storage === 'warehouse' ? state.warehouses[portId] : undefined
  if (order.storage === 'warehouse' && !depot) return { ok: false, reason: 'Rent a warehouse first.' }
  const held = (depot?.stock ?? ship.cargo)[good]
  const slots = depot ? storageCapacity(state, portId) - usedSlots(depot.stock) : availableHold(state) - usedSlots(ship.cargo)
  if (buying && quantity > stock) return { ok: false, reason: 'Not enough in stock.' }
  if (buying && quantity * goods[good].slots > slots) return { ok: false, reason: 'Not enough cargo space.' }
  if (!buying && quantity > held) return { ok: false, reason: depot ? 'Not enough in storage.' : 'Not enough on board.' }

  let total = 0
  let remaining = stock
  for (let i = 0; i < quantity; i++) {
    total += unitPrice(good, remaining, side)
    remaining += buying ? -1 : 1
  }
  if (buying && total > state.cash) return { ok: false, reason: `You need ${total - state.cash} more coins.` }

  // Allocate the average cost in whole coins. The last sale takes the remainder.
  const costBasis = buying ? total : Math.round((depot?.cost ?? ship.cargoCost)[good] * quantity / held)
  const freeSlots = slots + (buying ? -quantity : quantity) * goods[good].slots
  const nextPrice = buying && remaining === 0 ? null : unitPrice(good, remaining, side)
  return { ok: true, total, costBasis, freeSlots, nextPrice }
}

export function maxQuantity(state: GameState, order: TradeOrder) {
  const limit = order.storage === 'warehouse' ? storageCapacity(state, order.portId) : availableHold(state)
  let quantity = 0
  while (quantity < limit && quoteTrade(state, { ...order, quantity: quantity + 1 }).ok) quantity++
  return quantity
}

export function executeTrade(state: GameState, { order, expectedTotal }: TradeCommand): CommandResult {
  return settle(state, order, expectedTotal, false)
}

export function officeTrade(state: GameState, order: TradeOrder, limit: number): CommandResult {
  if (!state.offices[order.portId]?.active || order.storage !== 'warehouse') return { ok: false, reason: 'No administrator.' }
  let quantity = 0, total = 0, reason = 'Price outside limit'
  while (quantity < order.quantity) {
    const next = quote(state, { ...order, quantity: quantity+1 }, true)
    if (!next.ok) { reason = next.reason; break }
    const price = next.total - total
    if (order.side === 'buy' ? price > limit : price < limit) break
    total = next.total
    quantity++
  }
  if (!quantity) return { ok: false, reason }
  return settle(state, { ...order, quantity }, total, true)
}

function settle(state: GameState, order: TradeOrder, expectedTotal: number, office: boolean): CommandResult {
  const result = quote(state, order, office)
  if (!result.ok) return result
  const { total, costBasis } = result
  if (total !== expectedTotal) return { ok: false, reason: `Price changed. Review the new total of ${total} coins.` }

  const { portId, good, side, quantity } = order
  const direction = side === 'buy' ? 1 : -1
  const settled = chargeRent({ ...state, cash: state.cash - direction * total }, 0)
  const depot = order.storage === 'warehouse' ? state.warehouses[portId] : undefined
  const inventory = { ...(depot?.stock ?? state.ship.cargo) }
  const cost = { ...(depot?.cost ?? state.ship.cargoCost) }
  inventory[good] += direction * quantity
  cost[good] += direction * costBasis
  const stock = { ...state.stocks[portId] }
  stock[good] -= direction * quantity
  const need = state.unmetDemand[portId]
  const credit = side === 'sell' ? Math.min(quantity, need[good]) : 0
  const town = state.towns[portId]
  const entry = { ...order, date: state.date, tick: state.tick, total, costBasis, cashAfter: settled.cash }

  return {
    ok: true,
    state: {
      ...settled,
      towns: credit ? { ...state.towns, [portId]: { ...town, reputation: town.reputation + credit } } : state.towns,
      unmetDemand: credit ? { ...state.unmetDemand, [portId]: { ...need, [good]: need[good] - credit } } : state.unmetDemand,
      ship: depot ? state.ship : { ...state.ship, cargo: inventory, cargoCost: cost },
      warehouses: depot ? { ...state.warehouses, [portId]: { ...depot, stock: inventory, cost } } : state.warehouses,
      stocks: { ...state.stocks, [portId]: stock },
      reports: { ...state.reports, [portId]: { date: state.date, economy: town.economy, stock: { ...stock } } },
      ledger: [...state.ledger, entry],
    },
  }
}

export function tradingProfit(ledger: TradeEntry[]) {
  return ledger.reduce((sum, entry) =>
    entry.side === 'sell' ? sum + entry.total - entry.costBasis : sum, 0)
}
