import { availableHold, convoy, focus, groupExpenses, sailingProblem } from './fleet'
import { goods, ports, type GoodId, type PortId } from '../content/firstVoyage'
import { applyDirectCommand, departures, type CommandResult, type DirectCommand } from './commands'
import { usedSlots, type GameState } from './newGame'
import { maxQuantity, quoteTrade, tradingProfit, unitPrice } from './trade'
import { storageCapacity } from './warehouse'

export interface RouteAction {
  kind: 'buy' | 'sell' | 'load' | 'unload'
  good: GoodId
  quantity: number
  // Maximum buy price, minimum sell price or stock reserved when loading.
  limit: number
}
export interface Stop { portId: PortId, actions: RouteAction[] }
export type RouteCommand = { type: 'startRoute', stops: Stop[] } | { type: 'pauseRoute' }
export interface RouteState {
  stops: Stop[]
  active: boolean
  next: number
  lastTick: number
  started: number
  ledgerStart: number
  expenses: number
  idleTicks: number
  lastTrip?: { revenue: number, profit: number, ticks: number }
  notices: string[]
}

export function validStops(game: GameState, stops: Stop[]) {
  return stops.length >= 2 && stops.length <= 20 && stops.every(({ portId, actions }, i) =>
    Object.hasOwn(game.reports, portId) && portId !== stops[(i + 1) % stops.length].portId &&
    actions.length <= 20 && actions.every(action =>
      Object.hasOwn(game.ship.cargo, action.good) &&
      ['buy', 'sell', 'load', 'unload'].includes(action.kind) &&
      Number.isSafeInteger(action.quantity) && action.quantity > 0 &&
      Number.isSafeInteger(action.limit) && action.limit >= 0))
}

export function configureRoute(state: GameState, command: RouteCommand): CommandResult {
  if (state.ship.leaderId) return { ok: false, reason: 'Assign routes to the convoy leader.' }
  const { route } = state
  if (command.type === 'pauseRoute') {
    if (!route?.active) return { ok: false, reason: 'No route running.' }
    return { ok: true, state: { ...state, route: { ...route, active: false } } }
  }
  const { stops } = command
  if (!validStops(state, stops)) return { ok: false, reason: 'Use distinct adjacent ports and valid whole amounts.' }
  const { location } = state.ship
  if (location.kind !== 'docked') return { ok: false, reason: 'Dock before starting a route.' }
  if (route?.active) return { ok: false, reason: 'Pause the current route first.' }
  if (route?.lastTick === state.tick) return { ok: false, reason: 'Wait one tick before restarting.' }
  const start = stops.findIndex(stop => stop.portId === location.portId)
  if (start < 0) return { ok: false, reason: 'Include the current port in your route.' }
  // Start at the current dock and preserve the cyclic order.
  const ordered = structuredClone([...stops.slice(start), ...stops.slice(0, start)])
  const next: RouteState = {
    stops: ordered, next: 0, active: true, lastTick: -1,
    started: state.tick, ledgerStart: state.ledger.length, expenses: groupExpenses(state),
    idleTicks: route?.idleTicks ?? 0,
    lastTrip: route?.lastTrip, notices: [],
  }
  return { ok: true, state: processStop({ ...state, route: next }) }
}

function planAction(state: GameState, portId: PortId, action: RouteAction): { command?: DirectCommand, reason?: string } {
  const { kind, good, quantity, limit } = action
  const { ship } = state
  if (kind === 'load' || kind === 'unload') {
    const depot = state.warehouses[portId]
    if (!depot) return { reason: 'No rented warehouse' }
    const available = kind === 'load' ? depot.stock[good] - limit : ship.cargo[good]
    const space = kind === 'load' ? availableHold(state) - usedSlots(ship.cargo) : storageCapacity(state, portId) - usedSlots(depot.stock)
    const count = Math.min(quantity, available, Math.floor(space / goods[good].slots))
    const reason = count >= quantity ? undefined : count < available ? 'No more free space' :
      kind === 'load' && limit > 0 ? 'Warehouse reserve reached' : 'No more stock'
    if (count < 1) return { reason }
    return { command: { type: 'transfer', portId, good, quantity: count, direction: kind }, reason }
  }

  const order = { shipId: ship.id, portId, good, quantity, side: kind }
  const max = Math.min(maxQuantity(state, order), quantity)
  let count = 0
  while (count < max) {
    const stock = state.stocks[portId][good] + (kind === 'buy' ? -count : count)
    const price = unitPrice(good, stock, kind)
    if (kind === 'buy' ? price > limit : price < limit) break
    count++
  }
  let reason: string | undefined
  if (count < max) reason = 'Price limit reached'
  else if (count < quantity) {
    const next = quoteTrade(state, { ...order, quantity: count + 1 })
    if (!next.ok) reason = next.reason
  }
  if (!count) return { reason }
  order.quantity = count
  const quote = quoteTrade(state, order)
  if (!quote.ok) return { reason: quote.reason }
  return { command: { type: 'trade', order, expectedTotal: quote.total }, reason }
}

export function processStop(state: GameState): GameState {
  const route = state.route
  const { location } = state.ship
  if (!route?.active || location.kind !== 'docked' || route.lastTick === state.tick) return state
  const { portId, actions } = route.stops[route.next]
  const next = (route.next + 1) % route.stops.length
  const destination = route.stops[next].portId
  const updated = { ...route, lastTick: state.tick, notices: [...route.notices] }
  function notice(text: string) {
    updated.notices = [state.date + ' · ' + ports[portId].name + ' · ' + text, ...updated.notices].slice(0, 12)
  }
  function pause(reason: string) {
    notice(reason)
    return { ...state, route: { ...updated, active: false } }
  }
  if (portId !== location.portId || !departures(state).some(stop => stop.destination === destination)) {
    return pause('No available lane to next stop')
  }
  const blocked = sailingProblem(state)
  if (blocked) return pause(blocked)
  const owner = state.ship.id
  const members = convoy(state)
  // Each quantity is shared by the convoy. Fill the leader first, repricing
  // against the changed market before allocating the rest to another hold.
  for (const action of actions) {
    let remaining = action.quantity
    let reason: string | undefined
    for (const member of members) {
      const current = focus(state, member.id)
      const plan = planAction(current, portId, { ...action, quantity: remaining })
      reason = plan.reason
      const command = plan.command
      if (!command || (command.type !== 'transfer' && command.type !== 'trade')) continue
      const result = applyDirectCommand(current, command)
      if (!result.ok) { reason = result.reason; continue }
      state = focus(result.state, owner)
      remaining -= command.type === 'trade' ? command.order.quantity : command.quantity
      if (!remaining) break
    }
    if (remaining && reason) notice(action.kind + ' ' + goods[action.good].name + ' · ' + reason)
  }
  // Sales of return cargo belong to the loop that just ended.
  if (route.next === 0 && route.lastTick >= 0) {
    const trades = state.ledger.slice(route.ledgerStart).filter(t => members.some(ship => ship.id === t.shipId))
    updated.lastTrip = {
      revenue: trades.reduce((sum, entry) => sum + (entry.side === 'sell' ? entry.total : 0), 0),
      profit: tradingProfit(trades) - (groupExpenses(state) - route.expenses),
      ticks: state.tick - route.started,
    }
    updated.started = state.tick
    updated.ledgerStart = state.ledger.length
    updated.expenses = groupExpenses(state)
  }
  const sailing = applyDirectCommand(state, { type: 'sail', destination })
  if (!sailing.ok) return pause(sailing.reason)
  return { ...sailing.state, route: { ...updated, next } }
}
