import { useRef, useState } from 'react'
import {
  Anchor, CalendarDays, Coins, Compass, PackageOpen, Plus, Sailboat, ScrollText, UsersRound,
} from 'lucide-react'
import { goods, hulls, lanes, ports, type GoodId, type PortId } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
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

interface HarborProps {
  game: GameState
  onRestart: () => void
}

export function Harbor({ game, onRestart }: HarborProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const currentPort = game.ship.portId

  return (
    <>
      <header>
        <div className="wrap toolbar">
          <div className="brand"><Compass />Hansa</div>
          <div className="readout"><CalendarDays /><GameDate date={game.date} /></div>
          <div className="readout"><Coins />{game.cash} coins</div>
          <button className="new-game" onClick={() => dialog.current?.showModal()}>
            <Plus /> New Game
          </button>
        </div>
      </header>
      <main>
        <div className="harbor">
          <div className="wrap">
            <div className="eyebrow"><Anchor /> Docked in</div>
            <h1>{ports[currentPort].name}</h1>
            {game.knownLanes.map(id => {
              const lane = lanes[id]
              const destination = lane.ports.find(port => port !== currentPort)
              if (!destination || !lane.ports.includes(currentPort)) return null
              return (
                <p className="lane" key={id}>
                  <span className="route" aria-hidden="true" />
                  {ports[destination].name} · {lane.days} day by sea
                </p>
              )
            })}
          </div>
        </div>
        <div className="wrap ledger">
          <Vessel ship={game.ship} />
          <MarketReports reports={game.reports} />
        </div>
      </main>
      <dialog ref={dialog} aria-labelledby="restart-title">
        <h2 id="restart-title">Start a new game?</h2>
        <p>Your current game will be reset to the first day.</p>
        <form method="dialog">
          <button>Cancel</button>
          <button className="new-game" type="button" onClick={onRestart}>Start new game</button>
        </form>
      </dialog>
    </>
  )
}
