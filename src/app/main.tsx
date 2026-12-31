import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { firstVoyage, type PortId, type Scenario } from '../content/firstVoyage'
import { newGame, type GameState } from '../sim/newGame'
import { advanceTick, applyCommand, type Command, type GameEvent } from '../sim/simulation'
import { GameMenu } from '../ui/GameMenu'
import { Storage } from '../ui/Storage'
import { RouteEditor } from '../ui/RouteEditor'
import { readBindings } from './bindings'
import { hasSaves, writeSave } from './saves'
import { snapshot, type Snapshot } from './snapshot'
import { Fleet } from '../ui/Fleet'
import { Shipyard } from '../ui/Shipyard'
import { Harbor } from '../ui/Harbor'
import { createClock, type Speed } from './clock'
import '../ui/style.css'
import '../ui/trading.css'
import '../ui/chart.css'
import '../ui/management.css'
import '../ui/town.css'
import '../ui/fleet.css'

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

export type Panel = 'menu' | 'storage' | 'route' | 'fleet' | 'yard'

interface CampaignProps {
  start: Scenario | Snapshot
  startPaused: boolean
  replace: (start: Scenario | Snapshot) => void
}

function Campaign({ start, startPaused, replace }: CampaignProps) {
  const saved = 'game' in start ? start : undefined
  const [yardPort, setYardPort] = useState<PortId>()
  const [panel, setPanel] = useState<Panel>()
  const [bindings, setBindings] = useState(readBindings)
  const [saveError, setSaveError] = useState(false)
  const [session, setSession] = useState<Session>(() => ({ game: 'game' in start ? start.game : newGame(start), events: [], trading: false }))
  const [speed, setSpeed] = useState<Speed>(saved?.speed ?? 1)
  const [paused, setPaused] = useState(startPaused || !!saved)
  const [confirming, setConfirming] = useState(false)
  const [clock] = useState(() => createClock(ticks => setSession(s => advance(s, ticks)), saved?.fraction))

  useEffect(() => {
    function syncClock() {
      clock.setRate(document.hidden || paused || confirming || panel ? 0 : speed)
    }
    syncClock()
    document.addEventListener('visibilitychange', syncClock)
    return () => {
      document.removeEventListener('visibilitychange', syncClock)
      clock.setRate(0)
    }
  }, [clock, speed, paused, confirming, panel])

  const lastDay = useRef(session.game.date)
  useEffect(() => {
    if (session.game.date === lastDay.current) return
    lastDay.current = session.game.date
    async function autosave() {
      try {
        await writeSave(snapshot(session.game, speed, 0))
        setSaveError(false)
      } catch {
        setSaveError(true)
      }
    }
    void autosave()
  }, [session.game, speed])

  function showPanel(next?: Panel, portId?: PortId) {
    setYardPort(portId)
    setSession(current => ({ ...current, error: undefined }))
    setPanel(next)
  }

  function dispatch(command: Command) {
    clock.flush()
    setSession(current => {
      const result = applyCommand(current.game, command)
      if (!result.ok) return { ...current, error: result.reason }
      return {
        game: result.state,
        events: command.type === 'sail' || command.type === 'selectShip' ? [] : current.events,
        trading: false,
      }
    })
  }

  const close = () => showPanel()
  return (
    <>
      <Harbor key={session.game.ship.id}
        {...session}
        fraction={clock.fraction}
        onSail={destination => dispatch({ type: 'sail', destination })}
        onTrade={dispatch}
        onBuild={dispatch}
        onTrading={trading => setSession(current => ({ ...current, trading, error: undefined }))}
        onPanel={showPanel}
        bindings={bindings}
        onRestart={replace}
        onConfirming={setConfirming}
        speed={speed}
        paused={paused || !!panel}
        onPause={() => setPaused(!paused)}
        onSpeed={value => { setSpeed(value); setPaused(false) }}
        onStep={() => { if (paused) setSession(s => advance(s, 1)) }}
      />
      {saveError && <p role="alert">Autosave failed. Export your campaign from the game menu.</p>}
      {panel === 'menu' && <GameMenu capture={() => snapshot(session.game, speed, clock.fraction())}
        onLoad={replace} onClose={close} bindings={bindings} setBindings={setBindings} />}
      {panel === 'storage' && <Storage {...session} dispatch={dispatch} onClose={close} />}
      {panel === 'fleet' && <Fleet {...session} dispatch={dispatch} onPanel={showPanel} onClose={close} />}
      {panel === 'yard' && yardPort && <Shipyard {...session} dispatch={dispatch} portId={yardPort} onClose={close} />}
      {panel === 'route' && <RouteEditor {...session} dispatch={dispatch} onClose={close} />}
    </>
  )
}

function App({ returning }: { returning: boolean }) {
  const [session, setSession] = useState<{ id: number, start: Scenario | Snapshot }>({ id: 0, start: firstVoyage })
  return <Campaign key={session.id} start={session.start} startPaused={returning && session.id === 0}
    replace={start => setSession(previous => ({ id: previous.id + 1, start }))} />
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => console.error('Offline installation failed', error))
}

// An unattended reload should never rotate out the player's autosaves.
hasSaves().catch(() => false).then(returning => {
  createRoot(document.getElementById('root')!).render(<StrictMode><App returning={returning} /></StrictMode>)
})
