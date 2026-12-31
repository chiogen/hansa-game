import { useEffect, useState } from 'react'
import { hulls, ports, ticksPerDay, type HullId, type PortId } from '../content/firstVoyage'
import { holdSize, usedSlots, type GameState } from '../sim/newGame'
import { wearPerTrip, yardQuote, type YardCommand } from '../sim/fleet'
import { GameWindow } from './GameWindow'

interface YardProps {
  game: GameState
  portId: PortId
  error?: string
  onClose: () => void
  dispatch: (command: YardCommand) => void
}

const tabs = { construct: 'Construction', repair: 'Repair', upgrade: 'Upgrade', list: 'Order list' }
const workNames = { ...tabs, job: 'Harbor job' }

export function Shipyard({ game, portId, error, onClose, dispatch }: YardProps) {
  const { ship, orders } = game
  const [tab, setTab] = useState<keyof typeof tabs>('construct')
  const [choice, setChoice] = useState<HullId>('snaikka')
  const [initialCount] = useState(orders.length)
  useEffect(() => {
    if (orders.length > initialCount) setTab('list')
  }, [orders.length, initialCount])
  const local = orders.filter(order => order.portId === portId).reverse()
  const building = tab === 'construct'
  const hullId = building ? choice : ship.hullId
  const command: YardCommand = { type: 'yard', kind: tab === 'list' ? 'construct' : tab, portId, hullId }
  const quote = yardQuote(game, command)
  const hull = hulls[hullId]

  return <GameWindow title={ports[portId].name + ' shipyard'} onClose={onClose}
    help="Dock here to order work. Store lumber in a local warehouse. Materials and coins are deducted immediately. Close the window and run the clock to finish work.">
    <div className="management yard">
      <div className="switch" role="group" aria-label="Shipyard work">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map(id =>
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{tabs[id]}</button>)}
      </div>
      {tab === 'list' ? <>
        {!local.length && <p>No orders at this port yet.</p>}
        {local.map(order => <div className="yard-order" key={order.shipId + '-' + order.start}>
          <div className="slot-row">
            <div>{order.name}<span>{workNames[order.kind]} · {order.kind === 'job' ? '+40' : order.price} coins</span></div>
            <strong>{order.finish <= game.tick ? 'Complete' : Math.ceil((order.finish - game.tick) * 24 / ticksPerDay) + ' h left'}</strong>
          </div>
          {order.finish > game.tick && <progress aria-label={order.name} value={game.tick - order.start} max={order.finish - order.start} />}
        </div>)}
        <p>Resume time to finish work. Select newly launched ships in Fleet to hire their crew.</p>
      </> : <>
        {building ? <>
          <div className="hull-choices">
            {(Object.keys(hulls) as HullId[]).map(id => {
              const type = hulls[id]
              return <button key={id} aria-pressed={choice === id} onClick={() => setChoice(id)}>
                <strong>{type.name}</strong>
                <span>{type.capacity} slots · {type.requiredCrew} crew</span>
                <span>{type.crossing * 24 / ticksPerDay} h · {type.wear}% wear per leg</span>
              </button>
            })}
          </div>
          <p>Delivered without crew. Allow {hull.requiredCrew} more coins for the first week of wages.</p>
        </> : <>
          <h3>{ship.name} · {hull.name} · {ship.wear}% wear</h3>
          {tab === 'upgrade' ?
            <p>Reinforced planking reduces wear from {hull.wear}% to {wearPerTrip({ ...ship, reinforced: true })}% per leg. The new hold fits {hull.capacity - 1} slots. Currently carrying {usedSlots(ship.cargo)} of {holdSize(ship)}.</p> :
            <p>Restore the hull to 0% wear. At 100% wear the ship must be repaired to sail.</p>}
          <p>The ship stays in port until work finishes.</p>
        </>}
        <dl className="quote">
          <div><dt>Port</dt><dd>{ports[portId].name}</dd></div>
          {building && <div><dt>Local reputation</dt><dd>{quote.reputation} / {quote.permit} required</dd></div>}
          {!!quote.lumber && <div><dt>Stored lumber</dt><dd>{quote.stored} / {quote.lumber} required</dd></div>}
          <div><dt>Price · {game.cash} available</dt><dd>{quote.coins} coins</dd></div>
          <div><dt>Time</dt><dd>{quote.days} {quote.days === 1 ? 'day' : 'days'}</dd></div>
        </dl>
        {quote.reason && <p role="status">{quote.reason}</p>}
        <div className="actions"><button className="sail" disabled={!!quote.reason} onClick={() => dispatch(command)}>Confirm order</button></div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </GameWindow>
}
