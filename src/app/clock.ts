export const speeds = [0.5, 1, 2, 4] as const
export type Speed = typeof speeds[number]

// Keep fractional simulation time across speed changes and pauses. A delayed
// timeout can advance several ticks, but only whole ticks enter the simulation.
export function createClock(advance: (ticks: number) => void, initialFraction = 0) {
  let rate: Speed | 0 = 0
  let previous = 0
  let remainder = initialFraction * 1000
  let timer: ReturnType<typeof setTimeout>

  function flush() {
    const now = performance.now()
    remainder += (now - previous) * rate
    previous = now
    const ticks = Math.floor(remainder / 1000)
    remainder -= ticks * 1000
    if (ticks > 0) advance(ticks)
  }

  function schedule() {
    if (rate === 0) return
    timer = setTimeout(() => {
      flush()
      schedule()
    }, Math.ceil((1000 - remainder) / rate))
  }

  function setRate(next: Speed | 0) {
    clearTimeout(timer)
    flush()
    rate = next
    schedule()
  }

  // Rendering can interpolate within a tick, but never declare an arrival.
  function fraction() {
    return Math.min(1, (remainder + (performance.now() - previous) * rate) / 1000)
  }

  return { setRate, flush, fraction }
}
