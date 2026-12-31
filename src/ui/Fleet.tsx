import { useState } from 'react'
import { Anchor, Route } from 'lucide-react'
import type { Panel } from '../app/main'
import { goodIds, goods, hulls, portIds, ports, ticksPerDay, type PortId, type GoodId } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
import { availableHold, convoy, fleet, focus, pending, sailingProblem, type FleetCommand } from '../sim/fleet'
import { administratorWage, officeFee, officePermit, type OfficeCommand, type Policy } from '../sim/office'
import { GameWindow } from './GameWindow'

interface FleetProps {
  game: GameState
  error?: string
  onPanel: (panel: Panel, portId?: PortId) => void
  onClose: () => void
  dispatch: (command: FleetCommand | OfficeCommand) => void
}

function OfficeEditor({ game, dispatch, portId }: Pick<FleetProps, 'game' | 'dispatch'> & { portId: PortId }) {
  const office = game.offices[portId]
  const depot = game.warehouses[portId]
  const [policy, setPolicy] = useState<Policy>(office ?? { good: 'grain', reserve: 5, quantity: 2, maxBuy: 7, minSell: 14 })
  const labels = { reserve: 'Reserve', quantity: 'Units per day', maxBuy: 'Max buy price', minSell: 'Min sell price' }
  const save = (active: boolean) => dispatch({ type: 'office', portId, policy, active })
  return <>
    {!office && <p>Dock here with a warehouse and {officePermit} reputation to open an office. Local reputation · {game.towns[portId].reputation}</p>}
    <p>Each midnight the administrator buys up to the reserve or sells surplus within your price limits. Pay {administratorWage} coin per day while active.</p>
    <div className="fields">
      <label>Good<select value={policy.good} onChange={e => setPolicy({ ...policy, good: e.target.value as GoodId })}>
        {goodIds(game.ship.cargo).map(id => <option key={id} value={id}>{goods[id].name}</option>)}
      </select></label>
      <span>{depot ? depot.stock[policy.good] + ' in storage' : 'No warehouse'}</span>
    </div>
    <div className="fields policy">
      {(Object.keys(labels) as (keyof typeof labels)[]).map(key =>
        <label key={key}>{labels[key]}<input type="number" min={key === 'quantity' ? 1 : 0} value={policy[key]}
          onChange={e => setPolicy({ ...policy, [key]: Number(e.target.value) })} /></label>)}
    </div>
    {office && <p role="status">{office.active ? 'Active' : 'Inactive'} · {office.status}</p>}
    <div className="actions">
      <button className="sail" onClick={() => save(true)}>{office ? 'Save and activate' : 'Open office · ' + officeFee + ' coins'}</button>
      {office?.active && <button className="new-game" onClick={() => save(false)}>Pause administrator</button>}
    </div>
  </>
}

export function Fleet({ game, error, dispatch, onPanel, onClose }: FleetProps) {
  const [offices, setOffices] = useState(false)
  const { ship } = game
  const port = ship.location.kind === 'docked' ? ship.location.portId : undefined
  const [officePort, setOfficePort] = useState(port ?? portIds(game.reports)[0])
  const members = convoy(game)
  const vessels = fleet(game)
  const missing = hulls[ship.hullId].requiredCrew - ship.crew
  const problem = sailingProblem(game)
  const order = pending(game, ship.id)
  return <GameWindow title="Fleet and offices" onClose={onClose}
    help="Select a vessel to manage it on the map. At a shared dock, select the intended leader and add other idle ships. Pause the route before splitting. Crew cost one coin per sailor per week. Unpaid crew leave at the dock.">
    <div className="management fleet">
      <div className="switch">
        <button aria-pressed={!offices} onClick={() => setOffices(false)}>Ships · {vessels.length}</button>
        <button aria-pressed={offices} onClick={() => setOffices(true)}>Offices</button>
      </div>
      {offices ? <>
        <label className="office-port">Office port<select value={officePort} onChange={e => setOfficePort(e.target.value as PortId)}>
          {portIds(game.reports).map(id => <option key={id} value={id}>{ports[id].name}{game.offices[id] ? ' · Office' : ''}</option>)}
        </select></label>
        <OfficeEditor key={officePort} game={game} dispatch={dispatch} portId={officePort} />
      </> : <>
        <p>Select a ship to command it. Join idle ships at the same port under the selected leader.</p>
        {vessels.map(({ ship: vessel, route }) => {
          const { id, location, leaderId } = vessel
          const selected = id === ship.id
          const grouped = leaderId === ship.id
          const hull = hulls[vessel.hullId]
          const leader = vessels.find(v => v.ship.id === leaderId)
          const sameDock = location.kind === 'docked' && location.portId === port
          const canJoin = !leaderId && !vessels.some(v => v.ship.leaderId === id) && !order && !pending(game, id)
          return <div key={id} className="fleet-row">
            <button className="ship-select" aria-pressed={selected} aria-label={'Command ' + vessel.name}
              onClick={() => dispatch({ type: 'selectShip', shipId: id })}>
              <strong>{vessel.name} · {location.kind === 'docked' ? ports[location.portId].name : 'To ' + ports[location.destination].name}</strong>
              <span>{hull.name} · {vessel.crew}/{hull.requiredCrew} crew · {usedSlots(vessel.cargo)}/{availableHold(focus(game, id))} cargo · {vessel.wear}% wear</span>
              <span>{leader ? 'Following ' + leader.ship.name : route?.active ? 'On route' : pending(game, id) ? 'Harbor work' : route ? 'Route paused' : 'Manual control'}</span>
            </button>
            {!selected && !ship.leaderId && sameDock && !game.route?.active && !route?.active && (grouped || canJoin) &&
              <button className="new-game" onClick={() => dispatch({ type: grouped ? 'splitConvoy' : 'joinConvoy', shipId: id })}>
                {grouped ? 'Split off' : 'Join convoy'}
              </button>}
          </div>
        })}
        <h3>{ship.name}{members.length > 1 && ' · Convoy led by ' + members[0].name} · {game.cash} coins</h3>
        {ship.crew > 0 && <p>Weekly wages · {ship.crew} coins due in {Math.max(0, Math.ceil((ship.payday-game.tick)*24/ticksPerDay))} h</p>}
        {order ? <p role="status">Harbor work · {Math.ceil((order.finish-game.tick)*24/ticksPerDay)} h left</p> :
          problem && <p role="status">{problem}</p>}
        <div className="actions">
          {!!port && missing > 0 && <button className="sail" disabled={!!order || game.cash < missing} onClick={() => dispatch({ type: 'hireCrew' })}>Hire crew · {missing} coins</button>}
          {port && <button className="new-game" onClick={() => onPanel('yard', port)}><Anchor /> Shipyard</button>}
          {!ship.leaderId && <button className="new-game" onClick={() => onPanel('route')}><Route /> {members.length > 1 ? 'Convoy route' : 'Ship route'}</button>}
          {port && game.cash < 40 && !order && <button className="new-game"
            onClick={() => dispatch({ type: 'yard', kind: 'job', portId: port, hullId: ship.hullId })}>Harbor job · 1 day · +40 coins</button>}
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </GameWindow>
}
