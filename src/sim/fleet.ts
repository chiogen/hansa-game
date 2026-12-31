import { emptyInventory, hulls, lanes, ticksPerDay, type HullId, type LaneId, type PortId } from '../content/firstVoyage'
import type { CommandResult } from './commands'
import { completionTick, consumeLumber } from './town'
import type { Office } from './office'
import { holdSize, usedSlots, type GameState, type Ship, type Vessel } from './newGame'

export const shipPermit = 2
export const week = ticksPerDay * 7
export type Work = 'construct' | 'repair' | 'upgrade' | 'job'
export interface YardOrder {
  kind: Work
  portId: PortId
  shipId: string
  name: string
  hullId: HullId
  start: number
  finish: number
  price: number
}
export interface Company {
  otherShips: Vessel[]
  orders: YardOrder[]
  offices: Partial<Record<PortId, Office>>
  jobIncome: number
  spending: {
    wages: number, repairs: number, ships: number, upgrades: number,
    rent: number, payroll: number, administrators: number, offices: number,
  }
}

export function initialCompany(): Company {
  return {
    otherShips: [], orders: [], offices: {}, jobIncome: 0,
    spending: { wages: 0, repairs: 0, ships: 0, upgrades: 0, rent: 0, payroll: 0, administrators: 0, offices: 0 },
  }
}

export function pay(game: GameState, category: keyof Company['spending'], cost: number): GameState {
  return {
    ...game, cash: game.cash-cost, operatingCosts: game.operatingCosts+cost,
    spending: { ...game.spending, [category]: game.spending[category]+cost },
  }
}

export function fleet(game: GameState): Vessel[] {
  const { ship, route, voyage } = game
  return [{ ship, route, voyage }, ...game.otherShips].sort((a,b) => a.ship.id.localeCompare(b.ship.id))
}

export function focus(game: GameState, id: string): GameState {
  if (id === game.ship.id) return game
  const vessels = fleet(game)
  const target = vessels.find(v => v.ship.id === id)
  if (!target) throw new Error('Unknown vessel')
  return {
    ...game, ship: target.ship, route: target.route, voyage: target.voyage,
    otherShips: vessels.filter(v => v !== target),
  }
}

export function convoy(game: GameState): Ship[] {
  const leader = game.ship.leaderId ?? game.ship.id
  return fleet(game).map(v => v.ship).filter(s => s.id === leader || s.leaderId === leader)
    .sort((a,b) => Number(!!a.leaderId) - Number(!!b.leaderId))
}

export function crossingTime(game: GameState, lane: LaneId) {
  return lanes[lane].days * Math.max(...convoy(game).map(s => hulls[s.hullId].crossing))
}

export function pending(game: GameState, id: string) {
  return game.orders.find(o => o.shipId === id && o.finish > game.tick)
}

export function sailingProblem(game: GameState) {
  if (game.ship.leaderId) return 'Give sailing orders to the convoy leader.'
  for (const ship of convoy(game)) {
    if (pending(game, ship.id)) return ship.name + ' has an unfinished harbor order.'
    if (ship.wear >= 100) return ship.name + ' needs repairs.'
    if (ship.crew < hulls[ship.hullId].requiredCrew) return 'Crew required on ' + ship.name + '.'
  }
}

export function wearPerTrip(ship: Ship) {
  return Math.ceil(hulls[ship.hullId].wear / (ship.reinforced ? 2 : 1))
}

export type YardCommand = { type: 'yard', kind: Work, portId: PortId, hullId: HullId }
export type FleetCommand = YardCommand | { type: 'hireCrew' }
  | { type: 'selectShip', shipId: string } | { type: 'joinConvoy', shipId: string } | { type: 'splitConvoy', shipId: string }

export function yardQuote(game: GameState, { kind, portId, hullId }: YardCommand) {
  const { ship } = game
  const hull = hulls[hullId]
  const construct = kind === 'construct'
  const coins = construct ? hull.coins : kind === 'upgrade' ? 18 : kind === 'repair' ? Math.ceil(ship.wear / 4) : 0
  const lumber = construct ? hull.lumber : kind === 'upgrade' ? 2 : 0
  const days = construct ? hull.days : 1
  const depot = game.warehouses[portId]
  const stored = depot?.stock.lumber ?? 0
  const permit = construct ? shipPermit : 0
  const reputation = game.towns[portId]?.reputation ?? 0
  let reason: string | undefined
  if (ship.location.kind !== 'docked' || ship.location.portId !== portId) reason = 'Dock here first.'
  else if (!construct && pending(game, ship.id)) reason = 'This ship already has a harbor order.'
  else if (reputation < permit) reason = 'Earn the local shipbuilding permit by filling shortages.'
  else if (kind === 'repair' && !ship.wear) reason = 'Hull is in perfect condition.'
  else if (kind === 'upgrade' && ship.reinforced) reason = 'Already reinforced.'
  else if (kind === 'upgrade' && usedSlots(ship.cargo) >= holdSize(ship)) reason = 'Free one cargo slot first.'
  else if (kind === 'job' && game.cash >= 40) reason = 'Harbor jobs are for companies with fewer than 40 coins.'
  else if (stored < lumber) reason = 'Store ' + (lumber-stored) + ' more lumber in this port.'
  else if (game.cash < coins) reason = 'Need ' + (coins-game.cash) + ' more coins.'
  return { coins, lumber, stored, days, permit, reputation, reason }
}

function placeOrder(game: GameState, command: YardCommand): CommandResult {
  const { kind, portId, hullId } = command
  if (!Object.hasOwn(hulls, hullId)) return { ok: false, reason: 'Unknown hull.' }
  const { reason, coins, lumber, days } = yardQuote(game, command)
  if (reason) return { ok: false, reason }
  const { ship, tick, orders } = game
  const number = orders.length + 1
  const construct = kind === 'construct'
  const order: YardOrder = {
    kind, portId, start: tick, finish: completionTick(tick, days), price: coins,
    shipId: construct ? 'ship-' + number : ship.id,
    name: construct ? (hullId === 'cog' ? 'Nordstern' : 'Schwalbe') + ' ' + number : ship.name,
    hullId: construct ? hullId : ship.hullId,
  }
  const { warehouses, basis } = consumeLumber(game, portId, lumber)
  let next = { ...game, warehouses, orders: [...orders, order] }
  if (kind !== 'job') {
    const category = construct ? 'ships' : kind === 'upgrade' ? 'upgrades' : 'repairs'
    next = pay(next, category, coins)
    next.operatingCosts += basis
    next.spending[category] += basis
    if (!construct) next.ship = { ...ship, expenses: ship.expenses + coins + basis }
  }
  return { ok: true, state: next }
}

export function fleetCommand(game: GameState, command: FleetCommand): CommandResult {
  const { ship } = game
  if (command.type === 'yard') return placeOrder(game, command)
  if (command.type === 'hireCrew') {
    const count = hulls[ship.hullId].requiredCrew - ship.crew
    if (ship.location.kind !== 'docked' || count <= 0 || count > game.cash || pending(game, ship.id)) {
      return { ok: false, reason: 'Dock an idle ship and pay one coin per missing sailor.' }
    }
    const next = pay(game, 'wages', count)
    next.ship = { ...ship, crew: ship.crew+count, payday: game.tick+week, expenses: ship.expenses+count }
    return { ok: true, state: next }
  }
  const target = fleet(game).find(v => v.ship.id === command.shipId)
  if (!target) return { ok: false, reason: 'Unknown ship.' }
  if (command.type === 'selectShip') return { ok: true, state: focus(game, command.shipId) }
  const member = target.ship
  if (ship.id === member.id || ship.location.kind !== 'docked' || member.location.kind !== 'docked' ||
      ship.location.portId !== member.location.portId || ship.leaderId || game.route?.active || target.route?.active) {
    return { ok: false, reason: 'Use an idle leader and a second ship at the same dock.' }
  }
  const joining = command.type === 'joinConvoy'
  if (joining ? member.leaderId || game.otherShips.some(v => v.ship.leaderId === member.id) ||
      pending(game, member.id) || pending(game, ship.id) : member.leaderId !== ship.id) {
    return { ok: false, reason: 'Check convoy membership and harbor orders.' }
  }
  const otherShips = game.otherShips.map(v => v !== target ? v :
    { ...v, ship: { ...member, leaderId: joining ? ship.id : undefined } })
  return { ok: true, state: { ...game, otherShips } }
}

export function finishOrders(game: GameState) {
  for (const order of game.orders) {
    if (order.finish !== game.tick) continue
    const { portId, kind, shipId, hullId, name } = order
    if (kind === 'construct') {
      const ship: Ship = {
        id: shipId, name, hullId, location: { kind: 'docked', portId }, crew: 0, wear: 0,
        reinforced: false, payday: 0, expenses: 0, cargo: emptyInventory(game.ship.cargo), cargoCost: emptyInventory(game.ship.cargo),
      }
      game = { ...game, otherShips: [...game.otherShips, { ship }] }
    } else if (kind === 'job') {
      game = { ...game, cash: game.cash+40, jobIncome: game.jobIncome+40 }
    } else {
      const current = game.ship.id
      const next = focus(game, shipId)
      const ship = { ...next.ship, ...(kind === 'repair' ? { wear: 0 } : { reinforced: true }) }
      game = focus({ ...next, ship }, current)
    }
  }
  return game
}

export function payday(game: GameState): GameState {
  const { ship } = game
  if (!ship.crew || ship.payday > game.tick) return game
  // A crew at sea finishes its current crossing, even if payroll is short.
  if (ship.crew > game.cash) {
    if (ship.location.kind === 'sailing') return game
    return { ...game, ship: { ...ship, crew: 0, payday: 0 } }
  }
  const next = pay(game, 'wages', ship.crew)
  next.ship = { ...ship, payday: game.tick + week, expenses: ship.expenses + ship.crew }
  return next
}

export function availableHold(game: GameState) {
  return holdSize(game.ship) - Number(pending(game, game.ship.id)?.kind === 'upgrade')
}

export function groupExpenses(game: GameState) {
  return convoy(game).reduce((sum, ship) => sum + ship.expenses, 0)
}
