import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClock, type Speed } from '../src/app/clock'
import { firstVoyage, type PortId } from '../src/content/firstVoyage'
import { newGame, type GameState } from '../src/sim/newGame'
import { advanceTick, applyCommand, arrivalTime, departures, type GameEvent } from '../src/sim/simulation'

function sail(state: GameState, destination: PortId) {
  const result = applyCommand(state, { type: 'sail', destination })
  if (!result.ok) throw new Error(result.reason)
  return result.state
}

function run(state: GameState, ticks: number) {
  const events: GameEvent[] = []
  for (let i = 0; i < ticks; i++) {
    const next = advanceTick(state)
    state = next.state
    events.push(...next.events)
  }
  return { state, events }
}

describe('sailing', () => {
  it('rejects invalid departures without starting a voyage or advancing time', () => {
    const start = newGame(firstVoyage)
    expect(applyCommand(start, { type: 'sail', destination: 'lubeck' }).ok).toBe(false)
    expect(start).toEqual(newGame(firstVoyage))
    start.ship.crew--
    expect(applyCommand(start, { type: 'sail', destination: 'rostock' }).ok).toBe(false)
    start.ship.crew++
    start.knownLanes = []
    expect(applyCommand(start, { type: 'sail', destination: 'rostock' }).ok).toBe(false)
    expect(start.tick).toBe(0)
    expect(start.ship.location.kind).toBe('docked')
  })

  it('arrives once on tick 30, sees the new stock and can immediately return', () => {
    const start = newGame(firstVoyage)
    const outbound = sail(start, 'rostock')
    expect(outbound.tick).toBe(0)
    expect(applyCommand(outbound, { type: 'sail', destination: 'rostock' }).ok).toBe(false)
    const { state: atSea, events } = run(outbound, 29)
    expect(events).toEqual([])
    expect(atSea.ship.location).toEqual({
      kind: 'sailing', origin: 'lubeck', destination: 'rostock', laneId: 'lubeckRostock', elapsedTicks: 29,
    })
    expect(departures(atSea)).toEqual([])
    expect(applyCommand(atSea, { type: 'sail', destination: 'lubeck' }).ok).toBe(false)
    expect(atSea.stocks).toEqual(start.stocks)
    const arrival = advanceTick(atSea)
    expect(arrival.events).toEqual([{ type: 'arrival', portId: 'rostock' }])
    const docked = arrival.state
    expect(docked.ship.location).toEqual({ kind: 'docked', portId: 'rostock' })
    expect(docked.reports.rostock).toEqual({ date: '1370-05-02', stock: { grain: 8, lumber: 32, logs: 12, cloth: 12 }, economy: docked.towns.rostock.economy })
    expect(docked.reports.lubeck).toEqual(start.reports.lubeck)
    expect(docked.stocks.lubeck).toEqual({ grain: 32, lumber: 8, logs: 12, cloth: 12 })
    expect(advanceTick(docked).events).toEqual([])
    const home = run(sail(docked, 'lubeck'), 30)
    expect(home.events).toEqual([{ type: 'arrival', portId: 'lubeck' }])
    expect(home.state.reports.lubeck).toEqual({ date: '1370-05-03', stock: { grain: 34, lumber: 6, logs: 12, cloth: 12 }, economy: home.state.towns.lubeck.economy })
    expect(home.state.reports.rostock).toEqual(docked.reports.rostock)
    expect(start).toEqual(newGame(firstVoyage))
  })

  it('keeps reports unchanged at sea and refreshes the destination on a midday arrival', () => {
    const start = run(newGame(firstVoyage), 15).state
    const midway = run(sail(start, 'rostock'), 15).state
    expect(midway.date).toBe('1370-05-02')
    expect(midway.reports).toEqual(start.reports)
    const arrived = run(midway, 15).state
    expect(arrived.reports.rostock).toEqual({ date: midway.date, stock: midway.stocks.rostock, economy: midway.towns.rostock.economy })
  })

  it('rolls the calendar forward, consumes production first and never consumes unavailable stock', () => {
    const start = newGame({ ...firstVoyage, startDate: '1370-12-31' })
    start.stocks.lubeck.lumber = 1
    const { state, events } = run(start, 30)
    expect(state.date).toBe('1371-01-01')
    expect(state.stocks.lubeck.lumber).toBe(0)
    expect(state.reports.lubeck.date).toBe(state.date)
    expect(events).toEqual([{ type: 'shortage', portId: 'lubeck', good: 'lumber', missing: 1 }])
  })
})

describe('real-time clock', () => {
  afterEach(() => { vi.useRealTimers() })

  function voyage(speed: Speed) {
    vi.useFakeTimers()
    let state = sail(newGame(firstVoyage), 'rostock')
    const clock = createClock(count => { state = run(state, count).state })
    clock.setRate(speed)
    return { clock, read: () => state }
  }

  it.each([[0.5, 60000], [1, 30000], [2, 15000], [4, 7500]] as const)(
    'at %d× arrives in exactly %d ms',
    (speed, duration) => {
      const { read } = voyage(speed)
      const expected = run(read(), 30).state
      vi.advanceTimersByTime(duration - 1)
      expect(read().tick).toBe(29)
      expect(read().ship.location.kind).toBe('sailing')
      vi.advanceTimersByTime(1)
      expect(read()).toEqual(expected)
    },
  )

  it('retains a partial tick when pausing, resuming and changing speed', () => {
    const { read, clock } = voyage(1)
    vi.advanceTimersByTime(10500)
    clock.setRate(0)
    const paused = read()
    expect(paused.tick).toBe(10)
    vi.advanceTimersByTime(60000)
    expect(read()).toBe(paused)
    clock.setRate(0.5)
    vi.advanceTimersByTime(500)
    clock.setRate(4)
    vi.advanceTimersByTime(4812)
    expect(read().tick).toBe(29)
    vi.advanceTimersByTime(1)
    expect(read().tick).toBe(30)
    expect(read().ship.location.kind).toBe('docked')
  })
})

describe('map voyage information', () => {
  it('keeps the ETA fixed across midnight and clears it when docked', () => {
    const start = newGame({ ...firstVoyage, startDate: '1370-12-31' })
    expect(arrivalTime(start)).toBeNull()
    const crossing = sail(run(start, 15).state, 'rostock')
    const expected = { date: '1371-01-01', time: '12:00' }
    expect(arrivalTime(crossing)).toEqual(expected)
    expect(arrivalTime(run(crossing, 29).state)).toEqual(expected)
    expect(arrivalTime(run(crossing, 30).state)).toBeNull()
  })
})
