import { describe, expect, it } from 'vitest'
import { coastalTrade, firstVoyage, portIds, ticksPerDay } from '../src/content/firstVoyage'
import { newGame, type GameState } from '../src/sim/newGame'
import { advanceTick, applyCommand, type Command } from '../src/sim/simulation'
import { housing } from '../src/sim/town'
import { readSnapshot, snapshot } from '../src/app/snapshot'

function apply(state: GameState, command: Command) {
  const result = applyCommand(state, command)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}
function run(game: GameState, days = 1) {
  for (let i=0; i<days*ticksPerDay; i++) game = advanceTick(game).state
  return game
}

describe('town industry', () => {
  for (const scenario of [firstVoyage, coastalTrade]) {
    it('sustains ' + scenario.id + ' through an unattended year', () => {
      let game = newGame(scenario)
      const ports = portIds(game.stocks)
      const streak: Record<string,number> = {}
      const deficits: Record<string,number> = {}
      let worst = 0, peak = 0
      for (let day=1; day<=365; day++) {
        game = run(game)
        for (const id of ports) {
          const town = game.towns[id]
          expect(town.economy.population).toBeLessThanOrEqual(housing(town, game.tick))
          expect(town.economy.population).toBeGreaterThanOrEqual(90)
          for (const [good, stock] of Object.entries(game.stocks[id])) {
            const key = id + '/' + good
            peak = Math.max(peak,stock)
            expect(stock).toBeGreaterThanOrEqual(0)
            const short = game.unmetDemand[id][good] > 0
            streak[key] = short ? (streak[key] ?? 0)+1 : 0
            if (short) deficits[key] = (deficits[key] ?? 0)+1
            worst = Math.max(worst, streak[key])
          }
        }
      }
      expect(worst).toBeLessThanOrEqual(1)
      expect(peak).toBeLessThanOrEqual(60)
      expect(Math.max(...Object.values(deficits))).toBeLessThan(130)
      for (const id of ports) {
        expect(game.towns[id].economy.population).toBe(112)
        expect(game.towns[id].economy.happiness).toBeGreaterThanOrEqual(80)
      }
      expect(readSnapshot(snapshot(game, 1, 0)).game).toEqual(game)
    })
  }
})

function merchant() {
  const game = newGame(firstVoyage)
  game.towns.lubeck.reputation = 6
  game.cash = 1000
  return apply(game, { type: 'rent', portId: 'lubeck' })
}

function industrialPort() {
  const game = merchant()
  game.warehouses.lubeck!.stock.lumber = 8
  const camp = apply(game, { type: 'build', kind: 'logging', portId: 'lubeck', lot: 'mill' })
  return apply(camp, { type: 'build', kind: 'sawmill', portId: 'lubeck', lot: 'market' })
}

describe('private production', () => {
  it('uses the forest and private inputs, raises wages and restores a half-worked batch', () => {
    const start = industrialPort()
    const first = run(start, 3)
    expect(first.warehouses.lubeck!.stock).toMatchObject({ logs: 3, lumber: 0 })
    expect(first.stocks.lubeck).toMatchObject({ logs: 12, lumber: 4 })
    expect(first.towns.lubeck.economy.forest).toBe(86)
    expect(first.towns.lubeck.economy.laborBasket.cloth).toBe(1)
    expect(first.towns.lubeck.economy.merchantBasket.cloth).toBe(1)
    const working = run(first)
    expect(working.towns.lubeck.sites.market!.worked).toBe(1)
    expect(working.towns.lubeck.economy.payroll).toBe(8)
    expect(working.towns.lubeck.economy.wages).toBe(49)
    expect(working.cash).toBe(first.cash - 8 - 2)
    const loaded = readSnapshot(JSON.parse(JSON.stringify(snapshot(working, 4, .5)))).game
    const next = run(loaded)
    expect(next).toEqual(run(start,5))
    expect(next.warehouses.lubeck!.stock).toMatchObject({ logs: 6, lumber: 4 })
    expect(next.towns.lubeck.economy.cycles.at(-1)?.status).toBe('Made 4 lumber')
    expect(start.warehouses.lubeck!.stock.logs).toBe(0)
    expect(start.towns.lubeck.sites.market!.worked).toBe(0)
  })

  it('reports idle crews, missing materials, full stores, no cash and worker shortages', () => {
    const ready = run(industrialPort(), 2)
    const stopped = apply(ready, { type: 'toggleWorkshop', lot: 'mill', portId: 'lubeck' })
    const blocked = run(stopped, 2)
    const status = (game: GameState) => game.towns.lubeck.economy.cycles.filter(c => c.lot).map(c => c.status)
    expect(status(blocked)).toEqual(['Paused', 'Missing logs'])
    expect(blocked.cash).toBe(stopped.cash-4)
    const resumed = apply(blocked, { type: 'toggleWorkshop', lot: 'mill', portId: 'lubeck' })
    expect(status(run({ ...resumed, cash: 0 }))[0]).toBe('Cannot pay wages')
    expect(status(run({ ...resumed, warehouses: {} }))[0]).toBe('No private storage')
    const short = structuredClone(resumed)
    short.towns.lubeck.economy.population = 80
    expect(status(run(short))[0]).toBe('Not enough workers')
    resumed.warehouses.lubeck!.stock.grain = 30
    expect(status(run(resumed))[0]).toBe('Output storage full')
    expect(run(resumed).towns.lubeck.economy.payroll).toBe(0)
  })

  it('lets a supplied sawmill clear a construction shortage and carries the cost of logs', () => {
    const game = merchant()
    const depot = game.warehouses.lubeck!
    depot.stock.lumber = 5
    depot.stock.logs = 3
    depot.cost.logs = 18
    const mill = apply(game, { type: 'build', portId: 'lubeck', kind: 'sawmill', lot: 'market' })
    const order = { type: 'build', portId: 'lubeck', kind: 'warehouse', lot: 'mill' } as const
    expect(() => apply(mill, order)).toThrow(/4 more lumber/)
    const filled = run(mill, 5)
    expect(filled.warehouses.lubeck!.cost).toMatchObject({ logs: 0, lumber: 18 })
    const next = apply(filled, order)
    expect(next.operatingCosts - filled.operatingCosts).toBe(48)
    expect(next.warehouses.lubeck!.stock.lumber).toBe(0)
  })

  it('adds workers, lots, housing and public amenities as the town grows', () => {
    const game = merchant()
    game.warehouses.lubeck!.stock.lumber = 10
    const house = { type: 'build', portId: 'lubeck', kind: 'house', lot: 'west' } as const
    expect(() => apply(game, house)).toThrow(/residents/)
    const grown = run(game, 35)
    expect(grown.towns.lubeck.economy.population).toBe(105)
    expect(grown.towns.lubeck.economy.workers).toBeGreaterThan(50)
    const well = { type: 'build', portId: 'lubeck', kind: 'well', lot: 'market' } as const
    const housingOrder = apply(grown, house)
    grown.towns.lubeck.reputation = 5
    expect(() => apply(grown, well)).toThrow(/permit/)
    const open = run(apply(housingOrder, well), 3)
    expect(housing(open.towns.lubeck, open.tick)).toBe(124)
    expect(open.towns.lubeck.economy.amenities).toBe(5)
    expect(run(open, 120).towns.lubeck.economy.population).toBeGreaterThan(112)
  })

  it('migrates a version 2 construction order, stock and ship inventories', () => {
    const game = merchant()
    game.warehouses.lubeck!.stock.lumber = 4
    const old = JSON.parse(JSON.stringify(snapshot(run(apply(game, {
      type: 'buildWarehouse', lot: 'mill', portId: 'lubeck',
    })), 1, 0)))
    old.version = 2
    old.game.towns.lubeck.sites.mill = 0
    for (const town of Object.values(old.game.towns) as { economy?: unknown }[]) delete town.economy
    for (const inv of [old.game.ship.cargo, old.game.ship.cargoCost, old.game.stocks.lubeck,
      old.game.warehouses.lubeck.stock, old.game.warehouses.lubeck.cost]) {
      delete inv.logs
      delete inv.cloth
    }
    const save = readSnapshot(old)
    expect(save.version).toBe(4)
    expect(save.game.towns.lubeck.sites.mill).toMatchObject({ start: 0, kind: 'warehouse' })
    expect(save.game.stocks.lubeck.logs).toBe(12)
    expect(save.game.ship.cargo.cloth).toBe(0)
    expect(save.game.warehouses.lubeck!.stock.logs).toBe(0)
    expect(save.game.cash).toBe(old.game.cash)
  })
})

it('unblocks construction only after a lumber shipment reaches private storage', () => {
  const start = run(merchant(), 6)
  expect(start.stocks.lubeck.lumber).toBe(0)
  expect(start.towns.lubeck.economy.missing.lumber).toBe(2)
  const build = { type: 'build', kind: 'house', lot: 'mill', portId: 'lubeck' } as const
  expect(() => apply(start, build)).toThrow(/3 more lumber/)
  const abroad = run(apply(start, { type: 'sail', destination: 'rostock' }))
  const order = { shipId: abroad.ship.id, portId: 'rostock', side: 'buy', good: 'lumber', quantity: 3 } as const
  const loaded = apply(abroad, { type: 'trade', order, expectedTotal: 12 })
  const returned = run(apply(loaded, { type: 'sail', destination: 'lubeck' }))
  expect(() => apply(returned, build)).toThrow(/3 more lumber/)
  const supplied = apply(returned, { type: 'transfer', portId: 'lubeck', direction: 'unload', good: 'lumber', quantity: 3 })
  expect(apply(supplied, build).towns.lubeck.sites.mill?.kind).toBe('house')
})

it('reduces migration after persistent hardship and keeps unvisited reports dated', () => {
  const game = run(newGame(firstVoyage), 6)
  const town = game.towns.lubeck
  town.economy.happiness = 35
  const next = run(game)
  expect(next.towns.lubeck.economy.migration).toBe(-1)
  expect(next.towns.lubeck.economy.population).toBe(99)
  expect(next.reports.rostock.economy.population).toBe(100)
  expect(next.towns.rostock.economy.population).toBe(101)
})
