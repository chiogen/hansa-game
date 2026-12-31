import { storageCapacity } from '../src/sim/warehouse'
import { describe, expect, it } from 'vitest'
import { firstVoyage, coastalTrade, type GoodId, type PortId } from '../src/content/firstVoyage'
import { readSnapshot, snapshot } from '../src/app/snapshot'
import { newGame, type GameState } from '../src/sim/newGame'
import { advanceTick, applyCommand, type Command } from '../src/sim/simulation'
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
function sail(game: GameState, destination: PortId) {
  return run(apply(game, { type: 'sail', destination }), 30)
}
function trade(game: GameState, side: 'buy' | 'sell', good: GoodId, quantity: number, storage: 'ship' | 'warehouse' = 'ship') {
  if (game.ship.location.kind !== 'docked') throw new Error('At sea')
  const order = { shipId: game.ship.id, portId: game.ship.location.portId, side, good, quantity, storage }
  const quote = quoteTrade(game, order)
  if (!quote.ok) throw new Error(quote.reason)
  return apply(game, { type: 'trade', order, expectedTotal: quote.total })
}
const stops: Stop[] = [
  { portId: 'lubeck', actions: [{ kind: 'buy', good: 'grain', quantity: 10, limit: 7 }] },
  { portId: 'rostock', actions: [{ kind: 'sell', good: 'grain', quantity: 10, limit: 14 }] },
]

describe('sandbox markets', () => {
  it('reveals Wismar only on arrival and keeps old market reports until revisiting', () => {
    const start = newGame(coastalTrade)
    expect(start.reports.wismar).toBeUndefined()
    const first = sail(start, 'wismar')
    expect(first.reports.wismar.stock).toEqual({ grain: 20, lumber: 3, salt: 36, logs: 12, cloth: 12 })
    const home = sail(trade(first, 'buy', 'salt', 10), 'lubeck')
    expect(home.reports.wismar.stock.salt).toBe(26)
    expect(home.stocks.wismar.salt).toBe(30)
    expect(sail(home, 'wismar').reports.wismar.stock.salt).toBe(34)
    expect(readSnapshot(snapshot(home, 1, 0)).game).toEqual(home)
  })

  it('compares profit per day on fresh and flooded routes', () => {
    const atPort = sail(trade(newGame(coastalTrade), 'buy', 'grain', 10), 'rostock')
    const sold = trade(atPort, 'sell', 'grain', 10)
    const loaded = trade(sold, 'buy', 'lumber', 10)
    const direct = trade(sail(loaded, 'lubeck'), 'sell', 'lumber', 10)
    const viaWismar = (state: GameState) => {
      const unloaded = trade(sail(state, 'wismar'), 'sell', 'lumber', 10)
      return trade(sail(trade(unloaded, 'buy', 'salt', 10), 'lubeck'), 'sell', 'salt', 10)
    }
    const fresh = viaWismar(loaded)
    const flooded = structuredClone(loaded)
    flooded.stocks.wismar.lumber = 50
    const surplus = viaWismar(flooded)
    expect((fresh.cash - sold.cash) / 2).toBeGreaterThan(direct.cash - sold.cash)
    expect((surplus.cash - sold.cash) / 2).toBeLessThan(direct.cash - sold.cash)
  })

  it('preserves basis through transfers, rent, a round trip and a sale from storage', () => {
    const rented = apply(newGame(firstVoyage), { type: 'rent', portId: 'lubeck' })
    const bought = trade(rented, 'buy', 'grain', 4, 'warehouse')
    const transfer = { type: 'transfer', portId: 'lubeck', good: 'grain', quantity: 1 } as const
    const loaded = apply(bought, { ...transfer, direction: 'load' })
    expect(loaded.ship.cargoCost.grain).toBe(7)
    expect(loaded.warehouses.lubeck?.cost.grain).toBe(19)
    const stored = apply(loaded, { ...transfer, direction: 'unload' })
    expect(stored).toEqual(bought)
    expect(applyCommand(stored, { type: 'release', portId: 'lubeck' }).ok).toBe(false)
    const remote = sail(stored, 'rostock')
    expect(applyCommand(remote, { ...transfer, direction: 'load' }).ok).toBe(false)
    const home = sail(readSnapshot(snapshot(remote, 4, 0)).game, 'lubeck')
    expect(home.operatingCosts).toBe(6)
    const sold = trade(home, 'sell', 'grain', 4, 'warehouse')
    expect(sold.ledger).toHaveLength(2)
    expect(sold.ledger[1].costBasis).toBe(26)
    expect(sold.cash).toBe(100 + tradingProfit(sold.ledger) - sold.operatingCosts)
    expect(apply(sold, { type: 'release', portId: 'lubeck' }).warehouses).toEqual({})
  })

  it('enforces total warehouse capacity and recoups unpaid rent after a sale', () => {
    const game = apply(newGame(firstVoyage), { type: 'rent', portId: 'lubeck' })
    game.cash = 1000
    const full = trade(game, 'buy', 'grain', 30, 'warehouse')
    expect(() => trade(full, 'buy', 'lumber', 1, 'warehouse')).toThrow(/space/)
    const owing = run({ ...full, cash: 0 }, 30)
    expect(owing.cash).toBe(0)
    expect(owing.rentDue).toBe(2)
    const paid = trade(owing, 'sell', 'grain', 1, 'warehouse')
    expect(paid.cash).toBe(paid.ledger.at(-1)!.total - 2)
    expect(paid.rentDue).toBe(0)
  })
})

describe('routes and saves', () => {
  it('matches manual trading at each price limit and resumes at exactly the same tick', () => {
    const start = newGame(firstVoyage)
    const auto = apply(start, { type: 'startRoute', stops })
    expect(auto.ship.cargo.grain).toBe(4)
    expect(auto.cash).toBe(74)
    const midway = run(auto, 15)
    const save = snapshot(midway, 4, 0.25)
    const loaded = readSnapshot(JSON.parse(JSON.stringify(save)))
    expect(loaded).toEqual(save)
    const arrived = run(loaded.game, 15)
    const manual = trade(sail(trade(start, 'buy', 'grain', 4), 'rostock'), 'sell', 'grain', 4)
    expect(arrived.ledger.map(e => e.total)).toEqual([26, 58])
    expect(arrived.ledger).toEqual(manual.ledger.map(({ storage, ...entry }) => entry))
    expect(arrived.ship.cargo.grain).toBe(0)
    expect(arrived).toEqual(run(auto, 30))
    expect(run(arrived, 30).route?.lastTrip).toEqual({ ticks: 60, revenue: 58, profit: 32 })
  })

  it('includes sales at the home dock in the completed loop', () => {
    const auto = apply(newGame(firstVoyage), { type: 'startRoute', stops: [
      { portId: 'lubeck', actions: [{ kind: 'sell', good: 'lumber', quantity: 10, limit: 0 }] },
      { portId: 'rostock', actions: [{ kind: 'buy', good: 'lumber', quantity: 10, limit: 20 }] },
    ] })
    const home = run(auto, 60)
    expect(home.route?.lastTrip).toEqual({ ticks: 60, revenue: 140, profit: 70 })
    expect(home.cash).toBe(170)
  })

  it('honors reserves, skips impossible actions and returns control without teleporting', () => {
    const rented = apply(newGame(firstVoyage), { type: 'rent', portId: 'lubeck' })
    const start = trade(rented, 'buy', 'grain', 6, 'warehouse')
    const auto = apply(start, { type: 'startRoute', stops: [
      { portId: 'lubeck', actions: [{ kind: 'load', good: 'grain', quantity: 10, limit: 3 }] },
      { portId: 'rostock', actions: [{ kind: 'unload', good: 'grain', quantity: 3, limit: 0 }] },
    ] })
    expect(auto.ship.cargo.grain).toBe(3)
    expect(auto.warehouses.lubeck?.stock.grain).toBe(3)
    expect(applyCommand(auto, { type: 'sail', destination: 'rostock' }).ok).toBe(false)
    const next = run(auto, 30)
    expect(next.route?.notices[0]).toContain('No rented warehouse')
    const paused = apply(next, { type: 'pauseRoute' })
    expect(paused.ship.location.kind).toBe('sailing')
    const docked = run(paused, 32)
    expect(docked.ship.location).toEqual({ kind: 'docked', portId: 'lubeck' })
    expect(apply(docked, { type: 'startRoute', stops }).route?.idleTicks).toBe(2)
  })

  it('pauses on missing crew and refuses a repeated attempt in the same tick', () => {
    const game = newGame(firstVoyage)
    game.ship.crew = 0
    const blocked = apply(game, { type: 'startRoute', stops })
    expect(blocked.route?.active).toBe(false)
    expect(blocked.route?.notices[0]).toContain('Crew')
    expect(blocked.ledger).toHaveLength(0)
    expect(applyCommand(blocked, { type: 'startRoute', stops }).ok).toBe(false)
  })

  it('continues a 30-day run after changes to demand, route edits and reload', () => {
    const game = run(apply(newGame(firstVoyage), { type: 'startRoute', stops }), 30 * 15)
    game.stocks.rostock.grain = 120
    const changed = run(game, 60)
    expect(changed.route?.notices.some(msg => msg.includes('sell Grain'))).toBe(true)
    const docked = run(apply(changed, { type: 'pauseRoute' }), 30)
    const edited = structuredClone(stops)
    edited[1].actions[0].limit = 3
    const resumed = apply(docked, { type: 'startRoute', stops: edited })
    const end = run(readSnapshot(snapshot(resumed, 4, 0)).game, 12 * 30)
    expect(end).toEqual(run(resumed, 12 * 30))
    expect(end.tick).toBe(900)
    expect(end.cash).toBeGreaterThanOrEqual(0)
  })

  it('rejects future formats and incomplete or incompatible state', () => {
    const save = snapshot(newGame(firstVoyage), 1, 0)
    expect(() => readSnapshot({ ...save, version: 5 })).toThrow(/Unsupported/)
    expect(() => readSnapshot({ ...save, scenarioVersion: 3 })).toThrow(/Unsupported/)
    expect(() => readSnapshot({})).toThrow(/Damaged/)
    save.game.ship.cargo.grain = 11
    expect(() => readSnapshot(save)).toThrow(/Damaged/)
    save.game.ship.cargo.grain = 0
    delete save.game.reports.rostock
    expect(() => readSnapshot(save)).toThrow(/Damaged/)
  })
})

describe('town permits and warehouse construction', () => {
  const build = { type: 'buildWarehouse', portId: 'lubeck', lot: 'mill' } as const
  function bringLumber() {
    const rostock = sail(run(newGame(firstVoyage), 120), 'rostock')
    return sail(trade(rostock, 'buy', 'lumber', 8), 'lubeck')
  }
  function prepared() {
    const home = trade(bringLumber(), 'sell', 'lumber', 2)
    const rented = apply(home, { type: 'rent', portId: 'lubeck' })
    return apply(rented, { type: 'transfer', direction: 'unload', portId: 'lubeck', good: 'lumber', quantity: 6 })
  }

  it('only credits the local shortage once even when goods are resold', () => {
    const game = bringLumber()
    expect(game.unmetDemand.lubeck.lumber).toBe(2)
    const first = trade(game, 'sell', 'lumber', 1)
    expect(first.unmetDemand.lubeck.lumber).toBe(1)
    const sold = trade(first, 'sell', 'lumber', 3)
    const resale = trade(trade(sold, 'buy', 'lumber', 1), 'sell', 'lumber', 1)
    expect(resale.towns.lubeck.reputation).toBe(2)
    expect(resale.towns.rostock.reputation).toBe(0)
    expect(resale.unmetDemand.lubeck.lumber).toBe(0)
  })

  it('rejects invalid lots, missing permits, materials and funds without mutations', () => {
    expect(() => apply(bringLumber(), build)).toThrow(/permit/)
    const game = prepared()
    const before = structuredClone(game)
    expect(() => apply({ ...game, cash: 29 }, build)).toThrow(/coins/)
    expect(() => apply({ ...game, warehouses: {} }, build)).toThrow(/Rent/)
    const empty = apply(game, { type: 'transfer', direction: 'load', portId: 'lubeck', good: 'lumber', quantity: 6 })
    expect(() => apply(empty, build)).toThrow(/lumber/)
    expect(() => apply(sail(game, 'rostock'), build)).toThrow(/Dock/)
    expect(() => apply(game, { ...build, lot: 'bad' } as unknown as Command)).toThrow(/vacant/)
    expect(game).toEqual(before)
  })

  it('reserves immediately and completes offscreen on the same tick after a reload', () => {
    const game = prepared()
    const started = apply(game, build)
    expect(started.cash).toBe(game.cash - 30)
    expect(started.warehouses.lubeck?.stock.lumber).toBe(2)
    const basis = game.warehouses.lubeck!.cost.lumber - started.warehouses.lubeck!.cost.lumber
    expect(started.operatingCosts - game.operatingCosts).toBe(30 + basis)
    expect(() => apply(started, build)).toThrow(/vacant/)
    const away = sail(started, 'rostock')
    const save = snapshot(away, 4, 0)
    const almost = run(readSnapshot(JSON.parse(JSON.stringify(save))).game, 29)
    expect(storageCapacity(almost, 'lubeck')).toBe(30)
    const finished = run(almost, 1)
    expect(storageCapacity(finished, 'lubeck')).toBe(60)
    expect(finished).toEqual(run(away, 30))
    const home = sail(finished, 'lubeck')
    expect(() => apply(home, build)).toThrow(/vacant/)
    const own = apply(home, { type: 'release', portId: 'lubeck' })
    expect(storageCapacity(own, 'lubeck')).toBe(30)
    expect(own.warehouses.lubeck?.stock.lumber).toBe(2)
    expect(run(own, 30).cash).toBe(own.cash)
    expect(readSnapshot(snapshot(own, 4, 0)).game).toEqual(own)
    save.game.towns.lubeck.sites.mill!.start = away.tick + 1
    expect(() => readSnapshot(save)).toThrow(/Damaged/)
  })

  it('opens the completed warehouse even if the lease expired during the build', () => {
    const started = apply(prepared(), build)
    const empty = apply(started, { type: 'transfer', portId: 'lubeck', direction: 'load', good: 'lumber', quantity: 2 })
    const released = apply(empty, { type: 'release', portId: 'lubeck' })
    expect(storageCapacity(released, 'lubeck')).toBe(0)
    const done = run(released, 60)
    expect(storageCapacity(done, 'lubeck')).toBe(30)
    expect(done.warehouses.lubeck?.rented).toBe(false)
    expect(done.spending.rent).toBe(released.spending.rent)
    expect(done.spending.wages - released.spending.wages).toBe(8)
    expect(done.cash).toBe(released.cash - 8)
  })

  it('migrates a version 1 save with rented stock', () => {
    const { towns, warehouses, ...legacy } = prepared()
    const { stock, cost } = warehouses.lubeck!
    const save = readSnapshot({
      version: 1, scenarioVersion: 1, savedAt: new Date().toISOString(), fraction: 0, speed: 1,
      game: { ...legacy, warehouses: { lubeck: { stock, cost } } },
    })
    expect(save.version).toBe(4)
    expect(save.game.towns.lubeck).toEqual(newGame(firstVoyage).towns.lubeck)
    expect(save.game.warehouses).toEqual(warehouses)
  })
})
