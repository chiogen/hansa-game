import { describe, expect, it } from 'vitest'
import { firstVoyage, type GoodId, type PortId } from '../src/content/firstVoyage'
import { newGame, type GameState } from '../src/sim/newGame'
import { advanceTick, applyCommand, ticksPerDay, voyageSummary, type Command } from '../src/sim/simulation'
import { maxQuantity, quoteTrade, tradingProfit, unitPrice, type TradeOrder } from '../src/sim/trade'

const grain: TradeOrder = { shipId: 'seewind', portId: 'lubeck', side: 'buy', good: 'grain', quantity: 10 }

function command(game: GameState, action: Command) {
  const result = applyCommand(game, action)
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

function sail(game: GameState, destination: PortId) {
  let state = command(game, { type: 'sail', destination })
  for (let i = 0; i < ticksPerDay; i++) state = advanceTick(state).state
  return state
}

function trade(game: GameState, side: TradeOrder['side'], good: GoodId, quantity: number, expectedTotal: number) {
  if (game.ship.location.kind !== 'docked') throw new Error('Expected docked ship')
  const order = { ...grain, portId: game.ship.location.portId, side, good, quantity }
  expect(quoteTrade(game, order)).toMatchObject({ ok: true, total: expectedTotal })
  return command(game, { type: 'trade', order, expectedTotal })
}

function firstRoundTrip() {
  const loaded = trade(newGame(firstVoyage), 'buy', 'grain', 10, 80)
  const sold = trade(sail(loaded, 'rostock'), 'sell', 'grain', 10, 130)
  const returning = trade(sold, 'buy', 'lumber', 10, 70)
  return trade(sail(returning, 'lubeck'), 'sell', 'lumber', 10, 140)
}

describe('market prices and accounting', () => {
  it('uses the stock before buying and after selling, with a clamped spread', () => {
    expect(unitPrice('grain', 30, 'buy')).toBe(6)
    expect(unitPrice('grain', 29, 'sell')).toBe(5)
    expect(unitPrice('lumber', 100, 'buy')).toBe(4)
    expect(unitPrice('lumber', 99, 'sell')).toBe(3)
    const game = newGame(firstVoyage)
    expect(quoteTrade(game, { ...grain, quantity: 4 })).toEqual({
      ok: true, total: 26, nextPrice: 8, freeSlots: 6, costBasis: 26,
    })
    expect(game).toEqual(newGame(firstVoyage))
  })

  it('settles one full round trip with 120 coins of profit', () => {
    const home = firstRoundTrip()
    expect(home.date).toBe('1370-05-03')
    expect(home.cash).toBe(220)
    expect(home.ship.cargo).toEqual({ grain: 0, lumber: 0, logs: 0, cloth: 0 })
    expect(home.ship.cargoCost).toEqual({ grain: 0, lumber: 0, logs: 0, cloth: 0 })
    expect(home.stocks.lubeck.grain).toBe(24)
    expect(home.stocks.rostock.grain).toBe(16)
    expect(home.reports.rostock).toEqual({ date: '1370-05-02', stock: { grain: 18, lumber: 22, logs: 12, cloth: 12 }, economy: expect.objectContaining({ population: 100 }) })
    expect(home.ledger.map(entry => entry.cashAfter)).toEqual([20, 150, 80, 220])
    expect(home.ledger.map(entry => entry.costBasis)).toEqual([80, 80, 70, 70])
    expect(tradingProfit(home.ledger)).toBe(120)
    expect(home.operatingCosts).toBe(0)
  })

  it.each([[10, 110, 100, -10], [4, 38, 46, 8]])(
    'the next trip with %i grain costs %i and earns %i in revenue for %i profit',
    (quantity, buy, sell, profit) => {
      const loaded = trade(firstRoundTrip(), 'buy', 'grain', quantity, buy)
      const sold = trade(sail(loaded, 'rostock'), 'sell', 'grain', quantity, sell)
      expect(sold.cash).toBe(220 + profit)
      expect(tradingProfit(sold.ledger)).toBe(120 + profit)
    },
  )

  it('immediate reversal restores stock but costs one coin per unit', () => {
    const start = newGame(firstVoyage)
    const loaded = trade(start, 'buy', 'grain', 4, 26)
    expect(loaded.reports.lubeck.stock.grain).toBe(26)
    expect(loaded.reports.lubeck.stock).not.toBe(loaded.stocks.lubeck)
    expect(loaded.reports.rostock).toEqual(start.reports.rostock)
    const sold = trade(loaded, 'sell', 'grain', 4, 22)
    expect(sold.stocks).toEqual(start.stocks)
    expect(sold.ship).toEqual(start.ship)
    expect(sold.cash).toBe(96)
    expect(tradingProfit(sold.ledger)).toBe(-4)
    expect(start).toEqual(newGame(firstVoyage))
  })

  it('keeps unsold cost separate from profit across purchases and partial sales', () => {
    const one = trade(newGame(firstVoyage), 'buy', 'grain', 1, 6)
    const four = trade(one, 'buy', 'grain', 3, 20)
    expect(tradingProfit(four.ledger)).toBe(0)
    const three = trade(four, 'sell', 'grain', 1, 6)
    expect(three.ship.cargoCost.grain).toBe(19)
    expect(tradingProfit(three.ledger)).toBe(-1)
    const empty = trade(three, 'sell', 'grain', 3, 16)
    expect(empty.ship.cargoCost.grain).toBe(0)
    expect(tradingProfit(empty.ledger)).toBe(-4)
  })

  it('records only the latest day of unmet consumption', () => {
    const game = newGame(firstVoyage)
    game.stocks.lubeck.lumber = 1
    game.tick = 29
    const next = advanceTick(game).state
    expect(next.unmetDemand.lubeck.lumber).toBe(1)
    expect(game.unmetDemand.lubeck.lumber).toBe(0)
    next.tick = 59
    next.stocks.lubeck.lumber = 5
    expect(advanceTick(next).state.unmetDemand.lubeck.lumber).toBe(0)
  })

  it('allows the last unit and the last coin to change hands together', () => {
    const game = newGame(firstVoyage)
    game.stocks.lubeck.grain = 1
    game.cash = 20
    const order = { ...grain, quantity: 1 }
    expect(quoteTrade(game, order)).toMatchObject({ ok: true, total: 20, nextPrice: null })
    const loaded = trade(game, 'buy', 'grain', 1, 20)
    expect(loaded.cash).toBe(0)
    expect(loaded.reports.lubeck.stock.grain).toBe(0)
    expect(maxQuantity(loaded, order)).toBe(0)
    expect(trade(loaded, 'sell', 'grain', 1, 19).cash).toBe(19)
  })
})

describe('order validation', () => {
  function reject(game: GameState, change: Partial<TradeOrder>, reason: RegExp) {
    const before = structuredClone(game)
    const result = applyCommand(game, { type: 'trade', order: { ...grain, ...change }, expectedTotal: 80 })
    expect(result).toEqual({ ok: false, reason: expect.stringMatching(reason) })
    expect(game).toEqual(before)
  }

  it('rejects invalid quantities, incorrect ships, remote trades and orders at sea', () => {
    const game = newGame(firstVoyage)
    for (const quantity of [0, -1, 0.5, Infinity, NaN]) reject(game, { quantity }, /whole/)
    reject(game, { shipId: 'another' }, /own ship/)
    reject(game, { portId: 'rostock' }, /Dock/)
    reject(command(game, { type: 'sail', destination: 'rostock' }), {}, /Dock/)
  })

  it('enforces stock, combined space, cash and cargo without partial fills', () => {
    const game = newGame(firstVoyage)
    reject(game, { side: 'sell' }, /on board/)
    reject(game, { good: 'lumber' }, /coins/)
    expect(maxQuantity(game, { ...grain, good: 'lumber' })).toBe(5)
    const mixed = trade(game, 'buy', 'lumber', 1, 16)
    reject(mixed, {}, /space/)
    expect(maxQuantity(mixed, grain)).toBe(9)
    game.stocks.lubeck.grain = 2
    reject(game, {}, /stock/)
    expect(maxQuantity(game, grain)).toBe(2)
  })

  it('requires confirmation of a new total after a market update', () => {
    const game = newGame(firstVoyage)
    game.tick = 29
    const next = advanceTick(game).state
    reject(next, {}, /70 coins/)
    expect(trade(next, 'buy', 'grain', 10, 70).cash).toBe(30)
  })
})

it('separates unsold cargo from profit and resets the summary on departure', () => {
  const start = newGame(firstVoyage)
  expect(voyageSummary(start)).toBeNull()
  const loaded = trade(start, 'buy', 'grain', 10, 80)
  const arrived = sail(loaded, 'rostock')
  expect(voyageSummary(arrived)).toMatchObject({ cargoCost: 80, profit: 0 })
  const partial = trade(arrived, 'sell', 'grain', 4, 58)
  partial.ship.expenses = 2
  partial.operatingCosts = 2
  expect(voyageSummary(partial)).toMatchObject({
    cargoCost: 80, costOfSales: 32, revenue: 58, expenses: 2, profit: 24,
  })
  expect(voyageSummary(sail(partial, 'lubeck'))).toMatchObject({
    cargoCost: 48, costOfSales: 0, revenue: 0, expenses: 0, profit: 0,
  })
})
