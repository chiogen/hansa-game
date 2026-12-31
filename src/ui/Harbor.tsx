import { lazy, Suspense, useEffect, useState } from 'react'
import { GameWindow } from './GameWindow'
import type { BuildCommand } from '../sim/town'
import type { WorkshopCommand } from '../sim/economy'
import { EconomyReport } from './EconomyReport'
import { buildings, plans } from '../content/town'
import type { Panel } from '../app/main'
import type { Bindings } from '../app/bindings'
import type { Selection } from '../world/chart'
import {
  Anchor, BookOpen, CalendarDays, Coins, Compass, Landmark, Map, Menu, Route, Warehouse, PackageOpen, Pause, Play, Plus, Sailboat, Scale, ScrollText, StepForward, UsersRound, Waves,
} from 'lucide-react'
import { coastalTrade, firstVoyage, goods, hulls, type LaneId, ports, type PortId, type Scenario } from '../content/firstVoyage'
import { availableHold, crossingTime, sailingProblem } from '../sim/fleet'
import { usedSlots, type GameState } from '../sim/newGame'
import { arrivalTime, departures, ticksPerDay, voyageSummary, voyageTicks, type GameEvent } from '../sim/simulation'
import { speeds, type Speed } from '../app/clock'
import { unitPrice, type TradeCommand } from '../sim/trade'
import { LedgerWindow, TradeWindow } from './Trading'
import { GameDate, goodIcons, goodIds } from './market'

const Town = lazy(() => import('./Town').then(module => ({ default: module.Town })))
const BalticMap = lazy(() => import('./BalticMap').then(module => ({ default: module.BalticMap })))

function latestReceipt({ ledger, ship }: GameState) {
  for (let i = ledger.length - 1; i >= 0; i--) {
    if (ledger[i].shipId === ship.id) return ledger[i]
  }
}

function Vessel({ game, onPanel }: { game: GameState, onPanel: (panel: Panel, portId?: PortId) => void }) {
  const [showLedger, setShowLedger] = useState(false)
  const { ship } = game
  const latest = latestReceipt(game)
  const hull = hulls[ship.hullId]
  const capacity = availableHold(game)
  const used = usedSlots(ship.cargo)

  return (
    <section aria-label="Your ship" className="panel vessel">
      <div className="panel-heading">
        <Sailboat />
        <h2>{ship.name}</h2>
        <span className="hull">{hull.name} · {ship.wear}% wear</span>
        <button className="fleet-link" onClick={() => onPanel('fleet')}>Fleet</button>
      </div>
      <div className="manifest">
        <div className="stat">
          <UsersRound /> Crew
          <strong>{ship.crew} / {hull.requiredCrew}</strong>
        </div>
        <div className="stat">
          <PackageOpen /> Cargo hold
          <strong>{used} / {capacity}</strong>
        </div>
        <div className="slots" aria-hidden="true">
          {Array.from({ length: capacity }, (_, i) =>
            <span key={i} className={i < used ? 'filled' : ''} />
          )}
        </div>
        <div className="hold">
          <span>{used === 0 ? 'Hold empty' : goodIds(ship.cargo).filter(id => ship.cargo[id])
            .map(id => ship.cargo[id] + ' ' + goods[id].name).join(', ')}</span>
          <button onClick={() => setShowLedger(true)}><BookOpen /> Ledger</button>
        </div>
        <div className="ship-actions">
          <button onClick={() => onPanel('storage')}><Warehouse /> Warehouses</button>
          <button onClick={() => onPanel(ship.leaderId ? 'fleet' : 'route')}><Route /> {ship.leaderId ? 'Convoy' : 'Trade route'}{game.route && (game.route.active ? ' · On' : ' · Off')}</button>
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
          {goodIds(reports.lubeck.stock).map(good => (
            <tr key={good}>
              <th scope="row"><img alt="" src={goodIcons[good]} />{goods[good].name}</th>
              {portIds.map(id => {
                const stock = reports[id].stock[good]
                return <td key={id}>{view === 'Daily flow' ? <>
                  <span className="produced">+{reports[id].economy.produced[good]}</span>
                  <span className="consumed">−{reports[id].economy.consumed[good]}</span>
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

function passageLength(game: GameState, lane: LaneId) {
  const ticks = crossingTime(game, lane)
  return ticks === ticksPerDay ? '1 day by sea' : ticks * 24 / ticksPerDay + ' hours by sea'
}

function DiagnosticJourney({ game, events, error, onSail, onTrading }: JourneyProps) {
  const problem = sailingProblem(game)
  const { location } = game.ship
  if (location.kind === 'sailing') {
    const total = location.duration ?? voyageTicks(location.laneId)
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
            <button key={laneId} className="depart" disabled={!!problem} aria-label={'Sail to ' + ports[destination].name}
              onClick={() => onSail(destination)}>
              <Sailboat /> Sail to {ports[destination].name}
              <small>{passageLength(game, laneId)}</small>
            </button>
          ))}
        </div>
        {(error || problem) && <p role="alert">{error || problem}</p>}
      </div>
    </div>
  )
}

function PortDetails({ game, portId, close, enter, visiting }: {
  game: GameState, portId: PortId, close: () => void, enter: () => void, visiting: boolean
}) {
  const [tab, setTab] = useState(visiting ? 'People' : 'Market')
  const reputation = game.towns[portId].reputation
  const next = buildings.find(key => plans[key].reputation > reputation)
  const town = ports[portId]
  const report = game.reports[portId]
  if (!report) return <GameWindow title={town.name} onClose={close} help="Sail to this harbor to discover its market.">
    <div className="port-details"><p>Unvisited port. Dock here to see prices and production.</p></div>
  </GameWindow>
  return (
    <GameWindow title={town.name} onClose={close}
      help="Reports refresh when your ship docks. Compare daily production with local consumption to find demand.">
      <div className="port-details">
        <p>Reputation · {reputation} · {next ? 'Next permit at ' + plans[next].reputation : 'All permits earned'}</p>
        {!visiting && <button className="new-game" onClick={enter}><Landmark /> Visit {town.name}</button>}
        <p>Market report from <GameDate date={report.date} /></p>
        <div className="switch report-tabs" role="group" aria-label="Town report">
          {['Market', 'People', 'Production'].map(label =>
            <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}
        </div>
        {tab !== 'Market' ? <EconomyReport day={report.economy} production={tab === 'Production'} /> :
          goodIds(game.ship.cargo).map(id => (
          <section key={id}>
            <h3><img src={goodIcons[id]} alt="" />{goods[id].name}</h3>
            <dl className="quote">
              <div><dt>Stock</dt><dd>{report.stock[id]}</dd></div>
              <div><dt>Daily production / consumption</dt><dd>{report.economy.produced[id]} / {report.economy.consumed[id]}</dd></div>
              <div><dt>Buy / sell one</dt><dd>
                {report.stock[id] ? unitPrice(id, report.stock[id], 'buy') : '—'} / {unitPrice(id, report.stock[id], 'sell')} coins
              </dd></div>
            </dl>
          </section>
        ))}
      </div>
    </GameWindow>
  )
}

function Passage({ game, events, error, onSail }: Omit<JourneyProps, 'onTrading'>) {
  const [summaryOpen, setSummaryOpen] = useState(false)
  const { location } = game.ship
  const eta = arrivalTime(game)
  const summary = voyageSummary(game)
  if (location.kind === 'sailing' && eta) {
    return (
      <div className="passage underway">
        <div>
          <strong><Waves /> Sailing to {ports[location.destination].name}</strong>
          <span>Arrival <GameDate date={eta.date} /> · {eta.time}</span>
        </div>
        <progress aria-label="Voyage progress" value={location.elapsedTicks} max={location.duration ?? voyageTicks(location.laneId)} />
        <small>{game.route?.active ? 'Automatic route · Take manual control in Trade route.' : 'Dock to trade or set a new destination.'}</small>
      </div>
    )
  }
  if (location.kind !== 'docked') return null

  const problem = sailingProblem(game)
  const routes = departures(game)
  return (
    <div className="passage">
      <div className="port-status" role="status">
        <span>{events.some(e => e.type === 'arrival') ? 'Arrived in' : 'Docked in'}</span>
        <strong>{ports[location.portId].name}</strong>
      </div>
      {summary && <button className="summary-link" onClick={() => setSummaryOpen(true)}>Voyage summary</button>}
      {routes.map(({ laneId, destination }) => (
        <button key={laneId} className="sail" disabled={!!problem} aria-label={'Sail to ' + ports[destination].name}
          onClick={() => onSail(destination)}>
          <Sailboat /><span>Sail to {ports[destination].name}<small>{passageLength(game, laneId)}</small></span>
        </button>
      ))}
      {(error || problem || !routes.length) && <small role="alert">
        {error || problem || 'No known routes from this port.'}
      </small>}
      {summaryOpen && summary && (
        <GameWindow title="Voyage summary" onClose={() => setSummaryOpen(false)}
          help="Departure cargo includes unsold goods. Profit uses only the cost of goods sold at this stop, plus voyage expenses.">
          <div className="accounts">
            <p>{ports[summary.origin].name} → {ports[summary.destination].name} · Departed <GameDate date={summary.departureDate} /></p>
            <dl className="quote">
              <div><dt>Cargo purchase cost at departure</dt><dd>{summary.cargoCost} coins</dd></div>
              <div><dt>Sales at destination</dt><dd>{summary.revenue} coins</dd></div>
              <div><dt>Cost of goods sold</dt><dd>{summary.costOfSales} coins</dd></div>
              <div><dt>Operating expenses</dt><dd>{summary.expenses} coins</dd></div>
              <div><dt>Net profit</dt><dd>{summary.profit} coins</dd></div>
            </dl>
            <p>Sell cargo here to update the result. The next departure starts a new summary.</p>
          </div>
        </GameWindow>
      )}
    </div>
  )
}

interface HarborProps extends JourneyProps, TimeControlsProps {
  fraction: () => number
  trading: boolean
  onTrade: (command: TradeCommand) => void
  onBuild: (command: BuildCommand | WorkshopCommand) => void
  bindings: Bindings
  onPanel: (panel: Panel, portId?: PortId) => void
  onRestart: (scenario: Scenario) => void
  onConfirming: (open: boolean) => void
}

export function Harbor({
  game, events, error, onSail, trading, onTrade, onBuild, onTrading, onRestart, onConfirming, fraction, bindings, onPanel, ...controls
}: HarborProps) {
  const [selected, select] = useState<Selection>('ship')
  const [visiting, setVisiting] = useState<PortId>()
  const [details, setDetails] = useState(false)
  const [scenario, setScenario] = useState<Scenario>(firstVoyage)
  const sandbox = game.scenarioId === coastalTrade.id
  const [restart, setRestart] = useState(false)
  const [diagnostic, setDiagnostic] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const { location } = game.ship
  const focused = visiting ?? (selected === 'ship'
    ? (location.kind === 'docked' ? location.portId : location.destination) : selected)
  const census = game.reports[focused]?.economy
  const canTrade = location.kind === 'docked' && location.portId === focused
  const tradeReason = canTrade ? 'Trade (' + bindings.trade.toUpperCase() + ')' : 'Dock in ' + ports[focused].name + ' to trade.'
  const plain = !visiting && (diagnostic || unavailable)
  function enter() {
    setDetails(false)
    setVisiting(focused)
    window.scrollTo(0,0)
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== bindings.trade || event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        document.querySelector('dialog[open]') || (event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.matches('input, textarea, select')))) return
      if (canTrade) onTrading(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [canTrade, onTrading, bindings])

  function sail(destination: PortId) {
    select('ship')
    onSail(destination)
  }

  function showRestart(open: boolean) {
    onConfirming(open)
    setRestart(open)
  }

  return (
    <>
      <header>
        <div className="toolbar hud">
          <div className="chronometer">
            <div className="readout date">
              <CalendarDays /><GameDate date={game.date} />
              <progress aria-label="Day progress" value={game.tick % ticksPerDay} max={ticksPerDay} />
            </div>
            <TimeControls {...controls} />
          </div>
          <div className="town-focus">
            <button title="Port details" aria-label={ports[focused].name + ' details'} onClick={() => setDetails(true)}>
              <Landmark />
            </button>
            <div className="focus-census">
              {plain ? <strong>{ports[focused].name}</strong> : <h1>{ports[focused].name}</h1>}
              {census && <small title={'Last report · ' + game.reports[focused].date}>
                <UsersRound /> {census.population} · {census.happiness}% happy
              </small>}
            </div>
            {!plain && <button className="trade-action" title={tradeReason} disabled={!canTrade}
              aria-label={canTrade ? 'Trade' : tradeReason} onClick={() => onTrading(true)}>
              <Scale />Trade <kbd>{bindings.trade.toUpperCase()}</kbd>
            </button>}
          </div>
          <div className="company">
            <div className="readout"><Coins />{game.cash} coins</div>
            <button className="new-game" onClick={() => showRestart(true)}><Plus /> New Game</button>
            <button className="menu-toggle" title="Saves and settings" aria-label="Game menu" onClick={() => onPanel('menu')}><Menu /></button>
          </div>
        </div>
      </header>
      <main>
        {visiting ? (
          <Suspense fallback={<p>Drawing the waterfront…</p>}>
            <Town game={game} portId={visiting} running={!controls.paused && !restart} speed={controls.speed}
              leave={() => { setVisiting(undefined); select('ship') }}
              yard={() => onPanel('yard', visiting)} storage={() => onPanel('storage')} report={() => setDetails(true)} build={onBuild} error={error} />
          </Suspense>
        ) : plain ? (
          <DiagnosticJourney game={game} events={events} error={error} onSail={sail} onTrading={onTrading} />
        ) : (
          <section className={sandbox ? 'overworld sandbox' : 'overworld'} aria-label="Overworld">
            <Suspense fallback={<div className="chart-loading">Drawing the Baltic coast…</div>}>
              <BalticMap otherShips={game.otherShips} ship={game.ship} bindings={bindings} sandbox={sandbox} selected={selected} fraction={fraction} running={!controls.paused && !restart}
                onSelect={select} onUnavailable={() => setUnavailable(true)} />
            </Suspense>
            <div className="map-brand"><Compass /> Hansa</div>
            {game.reports[focused] && <button className="enter-town" onClick={enter}><Landmark /> Enter town</button>}
            <Passage game={game} events={events} error={trading ? undefined : error} onSail={sail} />
            {!canTrade && location.kind === 'docked' && <p className="map-notice" role="status">{tradeReason}</p>}
          </section>
        )}
        {details && <PortDetails game={game} visiting={!!visiting} portId={focused} enter={enter} close={() => setDetails(false)} />}
        {trading && location.kind === 'docked' && (
          <TradeWindow game={game} portId={location.portId} error={error}
            paused={controls.paused} onPause={controls.onPause} onTrade={onTrade} onClose={() => onTrading(false)} />
        )}
        <div className="wrap ledger">
          <Vessel game={game} onPanel={onPanel} />
          <MarketReports reports={game.reports} />
          {events.map(event => event.type === 'shortage' && (
            <p role="status" key={event.good}>
              {ports[event.portId].name} needed {event.missing} more {goods[event.good].name.toLowerCase()} today.
            </p>
          ))}
        </div>
        {!visiting && <div className="wrap chart-guide">
          {unavailable ? 'WebGL 2 unavailable. Using the harbor view.' : <>
            {!plain && <span>{(bindings.north + bindings.west + bindings.south + bindings.east).toUpperCase()} or drag to pan · Wheel to zoom · {bindings.trade.toUpperCase()} to trade</span>}
            {import.meta.env.DEV && <button onClick={() => { select('ship'); setDiagnostic(!diagnostic) }}>
              <Map />{plain ? 'Show map' : 'Harbor view'}
            </button>}
          </>}
        </div>}
      </main>
      {restart && <GameWindow title="Start a new game?" onClose={() => showRestart(false)}
        help="Starting again replaces the current campaign, including the ship, cargo and ledger.">
        <div className="restart">
          <p>Choose a scenario. Starting replaces unsaved progress.</p>
          <label><input type="radio" name="scenario" checked={scenario.id === firstVoyage.id}
            onChange={() => setScenario(firstVoyage)} /> First voyage · Lübeck and Rostock</label>
          <label><input type="radio" name="scenario" checked={scenario.id === coastalTrade.id}
            onChange={() => setScenario(coastalTrade)} /> Coastal trade · Discover Wismar and salt</label>
          <div>
            <button onClick={() => showRestart(false)}>Cancel</button>
            <button className="new-game" onClick={() => onRestart(scenario)}>Start new game</button>
          </div>
        </div>
      </GameWindow>}
    </>
  )
}
