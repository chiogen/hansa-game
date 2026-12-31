import { useRef, useState } from 'react'
import {
  Anchor, CalendarDays, Coins, Compass, PackageOpen, Pause, Play, Plus, Sailboat, ScrollText, StepForward, UsersRound, Waves,
} from 'lucide-react'
import { goods, hulls, lanes, ports, type GoodId, type PortId } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
import { departures, ticksPerDay, voyageTicks, type GameEvent } from '../sim/simulation'
import { speeds, type Speed } from '../app/clock'
import grain from './grain.svg'
import lumber from './lumber.svg'

const goodIcons = { grain, lumber }
const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' })

function GameDate({ date }: { date: string }) {
  return <time dateTime={date}>{dateFormat.format(new Date(date))}</time>
}

function Vessel({ ship }: { ship: GameState['ship'] }) {
  const hull = hulls[ship.hullId]
  const used = usedSlots(ship.cargo)

  return (
    <section aria-label="Your ship" className="panel vessel">
      <div className="panel-heading">
        <Sailboat />
        <h2>{ship.name}</h2>
        <span className="hull">{hull.name}</span>
      </div>
      <div className="manifest">
        <div className="stat">
          <UsersRound /> Crew
          <strong>{ship.crew} / {hull.requiredCrew}</strong>
        </div>
        <div className="stat">
          <PackageOpen /> Cargo hold
          <strong>{used} / {hull.capacity}</strong>
        </div>
        <div className="slots" aria-hidden="true">
          {Array.from({ length: hull.capacity }, (_, i) =>
            <span key={i} className={i < used ? 'filled' : ''} />
          )}
        </div>
        <p>{used === 0 ? 'Hold empty' : Object.keys(goods).map(key => {
          const id = key as GoodId
          return ship.cargo[id] ? ship.cargo[id] + ' ' + goods[id].name : ''
        }).filter(Boolean).join(', ')}</p>
      </div>
    </section>
  )
}

function MarketReports({ reports }: { reports: GameState['reports'] }) {
  const [daily, setDaily] = useState(false)
  const portIds = Object.keys(reports) as PortId[]

  return (
    <section aria-labelledby="markets" className="panel markets">
      <div className="panel-heading">
        <ScrollText />
        <h2 id="markets">Market reports</h2>
        <div className="switch" role="group" aria-label="Market view">
          <button aria-pressed={!daily} onClick={() => setDaily(false)}>Stock</button>
          <button aria-pressed={daily} onClick={() => setDaily(true)}>Daily flow</button>
        </div>
      </div>
      <table aria-label={daily ? 'Daily production and consumption' : 'Goods in stock'}>
        <thead>
          <tr>
            <th scope="col">Goods</th>
            {portIds.map(id => (
              <th scope="col" key={id}>{ports[id].name}<GameDate date={reports[id].date} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.keys(goods) as GoodId[]).map(good => (
            <tr key={good}>
              <th scope="row"><img alt="" src={goodIcons[good]} />{goods[good].name}</th>
              {portIds.map(id => (
                <td key={id}>{daily ? <>
                  <span className="produced">+{ports[id].production[good]}</span>
                  <span className="consumed">−{ports[id].consumption[good]}</span>
                </> : reports[id].stock[good]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {daily && <p className="legend">+ Produced &nbsp; / &nbsp; − Consumed per day</p>}
    </section>
  )
}

interface TimeControlsProps {
  speed: Speed
  paused: boolean
  onSpeed: (speed: Speed) => void
  onPause: () => void
  onStep: () => void
}

function TimeControls({ speed, paused, onSpeed, onPause, onStep }: TimeControlsProps) {
  return (
    <div className="switch clock" role="group" aria-label="Simulation speed">
      <button onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'} title={paused ? 'Resume' : 'Pause'}>
        {paused ? <Play /> : <Pause />}
      </button>
      {speeds.map(rate => (
        <button key={rate} aria-pressed={rate === speed} onClick={() => onSpeed(rate)}>
          {rate}×
        </button>
      ))}
      {paused && (
        <button onClick={onStep} aria-label="Advance one tick" title="Advance one tick">
          <StepForward />
        </button>
      )}
    </div>
  )
}

interface JourneyProps {
  game: GameState
  events: GameEvent[]
  error?: string
  onSail: (destination: PortId) => void
}

function Journey({ game, events, error, onSail }: JourneyProps) {
  const { location } = game.ship
  if (location.kind === 'sailing') {
    const total = voyageTicks(location.laneId)
    const percent = Math.floor(100 * location.elapsedTicks / total)
    return (
      <div className="harbor sailing">
        <div className="wrap">
          <div className="eyebrow"><Waves /> Sailing to</div>
          <h1>{ports[location.destination].name}</h1>
          <div className="voyage">
            <div className="lane">From {ports[location.origin].name}<span>{percent}%</span></div>
            <progress aria-label="Voyage progress" value={location.elapsedTicks} max={total} />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="harbor">
      <div className="wrap">
        <div aria-live="polite">
          <div className="eyebrow"><Anchor />
            {events.some(event => event.type === 'arrival') ? 'Arrived in' : 'Docked in'}
          </div>
          <h1>{ports[location.portId].name}</h1>
        </div>
        {departures(game).map(({ laneId, destination }) => (
          <div className="lane" key={laneId}>
            <button className="sail" onClick={() => onSail(destination)}>
              <Sailboat /> Sail to {ports[destination].name}
            </button>
            {lanes[laneId].days} day by sea
          </div>
        ))}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}

interface HarborProps extends JourneyProps, TimeControlsProps {
  onRestart: () => void
  onConfirming: (open: boolean) => void
}

export function Harbor({ game, events, error, onSail, onRestart, onConfirming, ...controls }: HarborProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const dayTick = game.tick % ticksPerDay

  return (
    <>
      <header>
        <div className="wrap toolbar">
          <div className="brand"><Compass />Hansa</div>
          <div className="readout date">
            <CalendarDays /><GameDate date={game.date} />
            <progress aria-label="Day progress" value={dayTick} max={ticksPerDay} />
          </div>
          <TimeControls {...controls} />
          <div className="readout"><Coins />{game.cash} coins</div>
          <button className="new-game" onClick={() => {
            dialog.current?.showModal()
            onConfirming(true)
          }}>
            <Plus /> New Game
          </button>
        </div>
      </header>
      <main>
        <Journey game={game} events={events} error={error} onSail={onSail} />
        <div className="wrap ledger">
          <Vessel ship={game.ship} />
          <MarketReports reports={game.reports} />
          {events.map(event => event.type === 'shortage' && (
            <p role="status" key={event.good}>
              {ports[event.portId].name} needed {event.missing} more {goods[event.good].name.toLowerCase()} today.
            </p>
          ))}
        </div>
      </main>
      <dialog ref={dialog} aria-labelledby="restart-title" onCancel={() => onConfirming(false)}>
        <h2 id="restart-title">Start a new game?</h2>
        <p>Your current game will be reset to the first day.</p>
        <form method="dialog" onSubmit={() => onConfirming(false)}>
          <button>Cancel</button>
          <button className="new-game" type="button" onClick={onRestart}>Start new game</button>
        </form>
      </dialog>
    </>
  )
}
