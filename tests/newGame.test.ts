import { describe, expect, it } from 'vitest'
import { firstVoyage, goods, hulls, lanes } from '../src/content/firstVoyage'
import { newGame, usedSlots } from '../src/sim/newGame'

describe('first voyage', () => {
  it('creates the same starting state on every run', () => {
    const game = newGame(firstVoyage)
    expect(game).toEqual(newGame(firstVoyage))
    expect(game).toMatchObject({
      date: '1370-05-01', tick: 0, cash: 100,
      ship: { id: 'seewind', location: { kind: 'docked', portId: 'lubeck' }, cargo: { grain: 0, lumber: 0 } },
      knownLanes: ['lubeckRostock'],
      stocks: {
        lubeck: { grain: 30, lumber: 10 },
        rostock: { grain: 10, lumber: 30 },
      },
    })
    expect(lanes[game.knownLanes[0]]).toEqual({ ports: ['lubeck', 'rostock'], days: 1 })
    const hull = hulls[game.ship.hullId]
    expect(game.ship.crew).toBe(hull.requiredCrew)
    expect(hull.capacity).toBe(10)
    expect(usedSlots(game.ship.cargo)).toBe(0)
    expect(usedSlots({ grain: 4, lumber: 6 })).toBe(10)
    expect(goods.logs).toMatchObject({ slots: 1, basePrice: 6, targetStock: 12 })
    expect(goods.cloth).toMatchObject({ slots: 1, basePrice: 14, targetStock: 12 })
    for (const good of [goods.grain, goods.lumber, goods.salt]) {
      expect(good).toMatchObject({ slots: 1, basePrice: 10, targetStock: 20 })
    }
  })

  it('isolates games, scenario data and dated market reports', () => {
    const original = structuredClone(firstVoyage)
    const game = newGame(firstVoyage)
    const other = newGame(firstVoyage)

    game.ship.cargo.grain = 5
    game.ship.location = { kind: 'docked', portId: 'rostock' }
    game.stocks.lubeck.grain -= 5
    game.knownLanes.pop()
    game.date = '1370-05-02'
    game.cash = 50
    expect(game.reports.lubeck).toEqual({ date: '1370-05-01', stock: original.stocks.lubeck, economy: other.towns.lubeck.economy })
    expect(game.reports.rostock).toEqual({ date: '1370-05-01', stock: original.stocks.rostock, economy: other.towns.rostock.economy })
    game.reports.rostock.stock.lumber = 0

    expect(firstVoyage).toEqual(original)
    expect(other).toEqual(newGame(original))
    expect(newGame(firstVoyage)).toEqual(other)
  })
})
