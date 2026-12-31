import { useRef, useState } from 'react'
import {
  Anchor, BookOpen, CalendarDays, Coins, Compass, PackageOpen, Pause, Play, Plus, Sailboat, Scale, ScrollText, StepForward, UsersRound, Waves,
} from 'lucide-react'
import { goods, hulls, lanes, ports, type PortId } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
import { departures, ticksPerDay, voyageTicks, type GameEvent } from '../sim/simulation'
import { speeds, type Speed } from '../app/clock'
import { unitPrice, type TradeCommand } from '../sim/trade'
import { LedgerWindow, TradeWindow } from './Trading'
import { GameDate, goodIcons, goodIds } from './market'

function Vessel({ game }: { game: GameState }) {
  const [showLedger, setShowLedger] = useState(false)
  const { ship } = game
  const latest = game.ledger.at(-1)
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
        <div className="hold">
          <span>{used === 0 ? 'Hold empty' : goodIds.filter(id => ship.cargo[id])
            .map(id => ship.cargo[id] + ' ' + goods[id].name).join(', ')}</span>
          <button onClick={() => setShowLedger(true)}><BookOpen /> Ledger</button>
        </div>
        {latest && <p role="status" className="receipt">
          {latest.side === 'buy' ? 'Bought' : 'Sold'} {latest.quantity} {goods[latest.good].name.toLowerCase()} for {latest.total} coins
          {latest.side === 'sell' && <> · Profit {latest.total - latest.costBasis}</>}
        </p>}
        {showLedger && <LedgerWindow game={game} onClose={() => setShowLedger(false)} />}
      </div>
    </section>
  )
}

function MarketReports({ reports }: { reports: GameState['reports'] }) {
  const [view, setView] = useState('Stock')
  const portIds = Object.keys(reports) as PortId[]

  return (
    <section aria-labelledby="markets" className="panel markets">
      <div className="panel-heading">
        <ScrollText />
        <h2 id="markets">Market reports</h2>
        <div className="switch" role="group" aria-label="Market view">
          {['Stock', 'Prices', 'Daily flow'].map(label =>
            <button key={label} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>
          )}
        </div>
      </div>
      <table aria-label={view === 'Daily flow' ? 'Daily production and consumption' : view === 'Prices' ? 'Buy and sell prices' : 'Goods in stock'}>
        <thead>
          <tr>
            <th scope="col">Goods</th>
            {portIds.map(id => (
              <th scope="col" key={id}>{ports[id].name}<GameDate date={reports[id].date} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {goodIds.map(good => (
            <tr key={good}>
              <th scope="row"><img alt="" src={goodIcons[good]} />{goods[good].name}</th>
              {portIds.map(id => {
                const stock = reports[id].stock[good]
                return <td key={id}>{view === 'Daily flow' ? <>
                  <span className="produced">+{ports[id].production[good]}</span>
                  <span className="consumed">−{ports[id].consumption[good]}</span>
                </> : view === 'Prices' ? <>
                  {stock ? unitPrice(good, stock, 'buy') : '—'} / {unitPrice(good, stock, 'sell')}
                </> : stock}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {view === 'Daily flow' && <p className="legend">+ Produced &nbsp; / &nbsp; − Consumed per day</p>}
      {view === 'Prices' && <p className="legend">Buy / Sell · Coins for the first unit</p>}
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
  onTrading: (open: boolean) => void
}

function Journey({ game, events, error, onSail, onTrading }: JourneyProps) {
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
        <div className="lane">
          <button className="sail" onClick={() => onTrading(true)}><Scale /> Trade</button>
          {departures(game).map(({ laneId, destination }) => (
            <button key={laneId} className="depart" aria-label={'Sail to ' + ports[destination].name}
              onClick={() => onSail(destination)}>
              <Sailboat /> Sail to {ports[destination].name}
              <small>{lanes[laneId].days} day by sea</small>
            </button>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}

interface HarborProps extends JourneyProps, TimeControlsProps {
  trading: boolean
  onTrade: (command: TradeCommand) => void
  onRestart: () => void
  onConfirming: (open: boolean) => void
}

export function Harbor({ game, events, error, onSail, trading, onTrade, onTrading, onRestart, onConfirming, ...controls }: HarborProps) {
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
        <Journey game={game} events={events} error={trading ? undefined : error} onSail={onSail} onTrading={onTrading} />
        {trading && game.ship.location.kind === 'docked' && (
          <TradeWindow game={game} portId={game.ship.location.portId} error={error}
            paused={controls.paused} onPause={controls.onPause} onTrade={onTrade} onClose={() => onTrading(false)} />
        )}
        <div className="wrap ledger">
          <Vessel game={game} />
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
