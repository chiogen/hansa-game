import { portIds, type GoodId, type PortId } from '../content/firstVoyage'
import type { GameState } from './newGame'
import type { CommandResult } from './commands'
import { officeTrade } from './trade'
import { pay } from './fleet'

export const officeFee = 12
export const officePermit = 2
export const administratorWage = 1

export interface Policy {
  good: GoodId
  reserve: number
  quantity: number
  maxBuy: number
  minSell: number
}
export interface Office extends Policy {
  active: boolean
  status: string
}
export type OfficeCommand = { type: 'office', portId: PortId, policy: Policy, active: boolean }

export function validPolicy(game: GameState, policy: Policy) {
  return Object.hasOwn(game.ship.cargo, policy.good) && policy.quantity > 0 &&
    [policy.quantity, policy.reserve, policy.maxBuy, policy.minSell].every(n => Number.isSafeInteger(n) && n >= 0)
}

export function configureOffice(game: GameState, { portId, policy, active }: OfficeCommand): CommandResult {
  if (!validPolicy(game, policy)) return { ok: false, reason: 'Check the good, daily quantity, reserve and price limits.' }
  if (!game.offices[portId]) {
    const { location } = game.ship
    if (location.kind !== 'docked' || location.portId !== portId) return { ok: false, reason: 'Dock here to open an office.' }
    if (game.towns[portId].reputation < officePermit) return { ok: false, reason: 'Earn two local reputation points first.' }
    if (!game.warehouses[portId]) return { ok: false, reason: 'Rent or build a local warehouse first.' }
    if (game.cash < officeFee) return { ok: false, reason: 'Not enough coins to open an office.' }
    game = pay(game, 'offices', officeFee)
  }
  const office = { ...policy, active, status: active ? 'Scheduled for midnight' : 'Paused' }
  return { ok: true, state: { ...game, offices: { ...game.offices, [portId]: office } } }
}

export function runOffices(game: GameState) {
  for (const portId of portIds(game.offices).sort()) {
    const office = game.offices[portId]!
    if (!office.active) continue
    const { good, reserve, maxBuy, minSell } = office
    const depot = game.warehouses[portId]
    let status: string
    if (!depot) status = 'No warehouse'
    else if (game.cash < administratorWage) status = 'Cannot pay administrator'
    else {
      game = pay(game, 'administrators', administratorWage)
      const surplus = depot.stock[good] - reserve
      const quantity = Math.min(office.quantity, Math.abs(surplus))
      const side = surplus > 0 ? 'sell' : 'buy'
      if (!quantity) status = 'Reserve met'
      else {
        const result = officeTrade(game, {
          shipId: 'office-' + portId, portId, good, side, quantity, storage: 'warehouse',
        }, surplus > 0 ? minSell : maxBuy)
        if (!result.ok) status = result.reason
        else {
          game = result.state
          const trade = game.ledger.at(-1)!
          status = (side === 'sell' ? 'Sold ' : 'Bought ') + trade.quantity + ' ' + good + ' for ' + trade.total + ' coins'
        }
      }
    }
    game = { ...game, offices: { ...game.offices, [portId]: { ...office, status } } }
  }
  return game
}
