import { describe, expect, it } from 'vitest'
import { readSnapshot, snapshot } from '../src/app/snapshot'
import { firstVoyage } from '../src/content/firstVoyage'
import { newGame, type GameState } from '../src/sim/newGame'
import { advanceTick, applyCommand, type Command } from '../src/sim/simulation'
import { availableHold, fleet, focus, week } from '../src/sim/fleet'
import { quoteTrade, tradingProfit } from '../src/sim/trade'
import type { Stop } from '../src/sim/routes'

function apply(game: GameState, command: Command) {
  const result = applyCommand(game, command)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
function run(game: GameState, ticks: number) {
  for (let i = 0; i < ticks; i++) game = advanceTick(game).state
  return game
}
function reload(game: GameState) {
  return readSnapshot(JSON.parse(JSON.stringify(snapshot(game, 1, 0)))).game
}
function prepared() {
  const game = apply(newGame(firstVoyage), { type: 'rent', portId: 'lubeck' })
  game.towns.lubeck.reputation = 2
  game.cash = 500
  game.warehouses.lubeck!.stock.lumber = 12
  game.warehouses.lubeck!.cost.lumber = 60
  return game
}
const build = { type: 'yard', kind: 'construct', hullId: 'snaikka', portId: 'lubeck' } as const
const sail = { type: 'sail', destination: 'rostock' } as const
const join = { type: 'joinConvoy', shipId: 'ship-1' } as const
const stops: Stop[] = [
  { portId: 'lubeck', actions: [{ kind: 'buy', good: 'grain', quantity: 17, limit: 50 }] },
  { portId: 'rostock', actions: [{ kind: 'sell', good: 'grain', quantity: 17, limit: 0 }] },
]
function pair() {
  const built = run(apply(prepared(), build), 90)
  const hired = apply(focus(built, 'ship-1'), { type: 'hireCrew' })
  return focus(hired, 'seewind')
}

describe('shipyard and crew', () => {
  it('requires local permits, materials and payment, then delivers once while the owner is away', () => {
    const start = prepared()
    expect(applyCommand(newGame(firstVoyage), build)).toMatchObject({ ok: false, reason: expect.stringMatching(/permit/) })
    expect(applyCommand({ ...start, warehouses: {} }, build).ok).toBe(false)
    expect(applyCommand({ ...start, cash: 79 }, build).ok).toBe(false)
    const paid = apply(start, build)
    expect(paid.cash).toBe(420)
    expect(paid.warehouses.lubeck).toMatchObject({ stock: { lumber: 7 }, cost: { lumber: 35 } })
    expect(paid.spending.ships).toBe(105)
    const waiting = reload(run(apply(paid, sail), 89))
    expect(waiting.otherShips).toHaveLength(0)
    const done = run(waiting, 1)
    expect(applyCommand(done, join).ok).toBe(false)
    const launched = apply(reload(done), { type: 'selectShip', shipId: 'ship-1' })
    expect(launched.ship).toMatchObject({ crew: 0, wear: 0, location: { portId: 'lubeck' } })
    expect(applyCommand(launched, sail).ok).toBe(false)
    const hired = apply(launched, { type: 'hireCrew' })
    expect(hired.cash).toBe(launched.cash - 5)
    expect(run(hired, week).spending.wages).toBe(18)
    const crossing = run(apply(hired, sail), 19)
    expect(crossing.ship.location).toMatchObject({ duration: 20, elapsedTicks: 19 })
    const arrived = run(reload(crossing), 1)
    expect(arrived.ship.wear).toBe(5)
    const repair = apply(arrived, { ...build, kind: 'repair', portId: 'rostock' })
    expect(repair.spending.repairs).toBe(2)
    const back = { type: 'sail', destination: 'lubeck' } as const
    expect(applyCommand(run(repair, 29), back).ok).toBe(false)
    const ready = run(reload(repair), 30)
    expect(ready.ship.wear).toBe(0)
    expect(apply(ready, back).ship.location.kind).toBe('sailing')
    expect(ready.otherShips).toHaveLength(1)
  })

  it('reserves upgrade space immediately and reduces wear only after completion', () => {
    const start = prepared()
    const upgrade = { ...build, kind: 'upgrade', hullId: 'cog' } as const
    start.ship.cargo.grain = 10
    expect(applyCommand(start, upgrade).ok).toBe(false)
    start.ship.cargo.grain = 9
    const work = apply(start, upgrade)
    expect(availableHold(work)).toBe(9)
    expect(applyCommand(work, sail).ok).toBe(false)
    expect(quoteTrade(work, { portId: 'lubeck', shipId: 'seewind', good: 'grain', quantity: 1, side: 'buy' }).ok).toBe(false)
    const done = run(reload(work), 30)
    expect(availableHold(done)).toBe(9)
    expect(run(apply(done, sail), 30).ship.wear).toBe(2)
  })

  it('lets an insolvent company recover a totally worn ship after unpaid crew leave', () => {
    const start = newGame(firstVoyage)
    start.cash = 0
    start.ship.wear = 100
    const docked = run(start, week)
    expect(docked.ship.crew).toBe(0)
    const job = apply(docked, { ...build, kind: 'job' })
    expect(applyCommand(job, { ...build, kind: 'job' }).ok).toBe(false)
    const paid = run(job, 30)
    expect(paid.jobIncome).toBe(40)
    const hired = apply(paid, { type: 'hireCrew' })
    expect(applyCommand(hired, sail).ok).toBe(false)
    const fixed = run(apply(hired, { ...build, kind: 'repair' }), 30)
    expect(fixed.cash).toBe(7)
    expect(applyCommand(fixed, sail).ok).toBe(true)
  })
})

describe('fleet routes', () => {
  it('shares each order once, follows the slower hull, and splits with cargo intact', () => {
    const group = apply(pair(), join)
    const follower = focus(group, 'ship-1')
    expect(applyCommand(follower, sail).ok).toBe(false)
    expect(applyCommand(follower, { type: 'startRoute', stops }).ok).toBe(false)
    const route = apply(group, { type: 'startRoute', stops })
    expect(route.ledger.map(entry => entry.quantity)).toEqual([10, 7])
    const crossing = reload(run(focus(route, 'ship-1'), 20))
    expect(crossing.ship.location).toEqual(crossing.otherShips[0].ship.location)
    expect(crossing.ship.location.kind).toBe('sailing')
    const split = { type: 'splitConvoy', shipId: 'ship-1' } as const
    expect(applyCommand(route, split).ok).toBe(false)
    const loop = focus(run(crossing, 40), 'seewind')
    expect(loop.route?.lastTrip).toMatchObject({ ticks: 60, profit: tradingProfit(loop.ledger) })
    expect(loop.ledger.map(entry => entry.quantity)).toEqual([10, 7, 10, 7, 10, 7])
    const dock = run(apply(loop, { type: 'pauseRoute' }), 30)
    const apart = apply(dock, split)
    expect(apart.otherShips[0].ship.leaderId).toBeUndefined()
    expect(apart.otherShips[0].route).toBeUndefined()
    expect(fleet(apart).map(v => v.ship.cargo.grain)).toEqual([10, 7])
    expect(reload(apart)).toEqual(apart)
  })

  it('advances independent assignments and computes the same accounts under either selection', () => {
    const first = apply(pair(), { type: 'startRoute', stops })
    const both = apply(focus(first, 'ship-1'), { type: 'startRoute', stops })
    const result = run(both, 120)
    expect(result).toEqual(focus(run(focus(both, 'seewind'), 120), 'ship-1'))
    expect(result.route?.lastTrip?.ticks).toBe(40)
    expect(result.otherShips[0].route?.lastTrip?.ticks).toBe(60)
    expect(reload(result)).toEqual(result)
  })

  it('rejects duplicate ships, a second active order owner and inconsistent convoy positions on import', () => {
    const group = apply(pair(), join)
    const route = apply(group, { type: 'startRoute', stops })
    const member = route.otherShips[0]
    expect(() => reload({ ...route, otherShips: [member, member] })).toThrow()
    expect(() => reload({ ...route, otherShips: [{ ...member, route: route.route }] })).toThrow()
    expect(() => reload({ ...route, otherShips: group.otherShips })).toThrow()
  })
})

it('trades to a warehouse reserve while away, respects limits and stops charging when paused', () => {
  const policy = { good: 'grain', reserve: 3, quantity: 2, maxBuy: 50, minSell: 0 } as const
  const activate = { type: 'office', portId: 'lubeck', policy, active: true } as const
  expect(applyCommand(newGame(firstVoyage), activate).ok).toBe(false)
  const opened = apply(prepared(), activate)
  const filled = run(apply(opened, sail), 60)
  expect(filled.ledger.map(entry => entry.quantity)).toEqual([2, 1])
  expect(filled.warehouses.lubeck!.stock.grain).toBe(3)
  expect(filled.spending).toMatchObject({ offices: 12, administrators: 2 })
  const held = run(apply(reload(filled), { ...activate, policy: { ...policy, reserve: 1, minSell: 100 } }), 30)
  expect(held.ledger).toHaveLength(2)
  const sold = run(apply(held, { ...activate, policy: { ...policy, reserve: 1 } }), 30)
  expect(sold.ledger.at(-1)).toMatchObject({ side: 'sell', quantity: 2, shipId: 'office-lubeck' })
  expect(sold.warehouses.lubeck!.stock.grain).toBe(1)
  const paused = run(apply(sold, { ...activate, active: false }), 30)
  expect(paused.spending.administrators).toBe(4)
  expect(paused.spending.offices).toBe(12)
})

it('migrates an active version 3 route with the original crew, cargo and company costs', () => {
  const running = run(apply(prepared(), { type: 'startRoute', stops }), 15)
  const { otherShips, orders, spending, jobIncome, offices, ship, ...previous } = running
  const { wear, payday, expenses, reinforced, ...oldShip } = ship
  const imported = readSnapshot({
    version: 3, scenarioVersion: 1, savedAt: new Date().toISOString(), fraction: 0, speed: 1,
    game: { ...previous, ship: oldShip },
  }).game
  expect(imported.ship).toMatchObject({ ...oldShip, wear: 0, payday: imported.tick + week })
  expect(imported.operatingCosts).toBe(running.operatingCosts)
  expect(imported.route?.active).toBe(true)
  expect(run(imported, 15).ledger.at(-1)).toMatchObject({ side: 'sell', portId: 'rostock' })
})
