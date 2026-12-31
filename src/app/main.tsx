import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { firstVoyage } from '../content/firstVoyage'
import { newGame, type GameState } from '../sim/newGame'
import { advanceTick, applyCommand, type Command, type GameEvent } from '../sim/simulation'
import { Harbor } from '../ui/Harbor'
import { createClock, type Speed } from './clock'
import '../ui/style.css'
import '../ui/trading.css'
import '../ui/chart.css'

interface Session {
  game: GameState
  events: GameEvent[]
  trading: boolean
  error?: string
}

function advance(session: Session, count: number): Session {
  let { game, events } = session
  for (let i = 0; i < count; i++) {
    const result = advanceTick(game)
    // Keep local notices visible until the next day or departure.
    if (game.date !== result.state.date) events = []
    game = result.state
    const { location } = game.ship
    if (location.kind === 'docked') {
      events = events.concat(result.events.filter(event => event.portId === location.portId))
    }
  }
  return { ...session, game, events }
}

function Campaign({ onRestart }: { onRestart: () => void }) {
  const [session, setSession] = useState<Session>(() => ({ game: newGame(firstVoyage), events: [], trading: false }))
  const [speed, setSpeed] = useState<Speed>(1)
  const [paused, setPaused] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [clock] = useState(() => createClock(ticks => setSession(s => advance(s, ticks))))

  useEffect(() => {
    function syncClock() {
      clock.setRate(document.hidden || paused || confirming ? 0 : speed)
    }
    syncClock()
    document.addEventListener('visibilitychange', syncClock)
    return () => {
      document.removeEventListener('visibilitychange', syncClock)
      clock.setRate(0)
    }
  }, [clock, speed, paused, confirming])

  function dispatch(command: Command) {
    clock.flush()
    setSession(current => {
      const result = applyCommand(current.game, command)
      if (!result.ok) return { ...current, error: result.reason }
      return {
        game: result.state,
        events: command.type === 'sail' ? [] : current.events,
        trading: false,
      }
    })
  }

  return (
    <Harbor
      {...session}
      fraction={clock.fraction}
      onSail={destination => dispatch({ type: 'sail', destination })}
      onTrade={dispatch}
      onTrading={trading => setSession(current => ({ ...current, trading, error: undefined }))}
      onRestart={onRestart}
      onConfirming={setConfirming}
      speed={speed}
      paused={paused}
      onPause={() => setPaused(!paused)}
      onSpeed={value => { setSpeed(value); setPaused(false) }}
      onStep={() => { if (paused) setSession(s => advance(s, 1)) }}
    />
  )
}

function App() {
  const [session, setSession] = useState(0)
  return <Campaign key={session} onRestart={() => setSession(previous => previous + 1)} />
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
