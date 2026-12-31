import { useState } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { goods, portIds, ports, type GoodId, type PortId } from '../content/firstVoyage'
import { convoy } from '../sim/fleet'
import type { GameState } from '../sim/newGame'
import type { RouteAction, RouteCommand, Stop } from '../sim/routes'
import { ticksPerDay } from '../sim/simulation'
import { GameWindow } from './GameWindow'
import { goodIds } from './market'

interface RouteProps {
  game: GameState
  error?: string
  onClose: () => void
  dispatch: (command: RouteCommand) => void
}

const example: Stop[] = [
  { portId: 'lubeck', actions: [{ kind: 'buy', good: 'grain', quantity: 10, limit: 7 }] },
  { portId: 'rostock', actions: [{ kind: 'sell', good: 'grain', quantity: 10, limit: 14 }] },
]

export function RouteEditor({ game, error, onClose, dispatch }: RouteProps) {
  const { route } = game
  const [stops, setStops] = useState<Stop[]>(route?.stops ?? example)
  const ships = convoy(game)
  const active = route?.active
  const last = route?.lastTrip
  const known = portIds(game.reports)
  const docked = game.ship.location.kind === 'docked'

  function changeStop(index: number, patch: Partial<Stop>) {
    setStops(stops.map((stop, i) => i === index ? { ...stop, ...patch } : stop))
  }
  function changeAction(stop: number, index: number, patch: Partial<RouteAction>) {
    changeStop(stop, { actions: stops[stop].actions.map((action, i) => i === index ? { ...action, ...patch } : action) })
  }
  function move(index: number, to: number) {
    const next = [...stops]
    next.splice(to, 0, ...next.splice(index, 1))
    setStops(next)
  }

  return <GameWindow title="Trade route" onClose={onClose}
    help="The route runs orders from top to bottom at each stop and repeats. Price limits apply to each unit. A load reserve leaves that many units in storage. Take manual control to edit.">
    <div className="management">
      <strong>{ships.map(ship => ship.name).join(' · ')}</strong>
      {ships.length > 1 && <p>Convoy orders share each quantity across holds, leader first. All ships sail at the slowest speed.</p>}
      <p>{active ? 'Running · Next stop ' + ports[route.stops[route.next].portId].name :
        docked ? 'Start at the current dock. Only known markets can be automated. The clock stops while editing.' :
        'Close this window and finish the crossing before editing or starting a route.'}</p>
      {route && <div className="observation">
        {last ? <>Last loop · {last.revenue} coins revenue · {last.profit} profit · {(last.ticks / ticksPerDay).toFixed(1)} days · {(last.profit * ticksPerDay / last.ticks).toFixed(1)} coins per day</> : 'No completed loop yet'}
        <br />Idle at dock · {(route.idleTicks / ticksPerDay).toFixed(1)} days
      </div>}
      {route && route.notices.length > 0 && <details open>
        <summary>Skipped or limited orders</summary>
        <ul>{route.notices.map((text, i) => <li key={i}>{text}</li>)}</ul>
      </details>}
      {active && <button className="new-game" onClick={() => dispatch({ type: 'pauseRoute' })}>Take manual control</button>}
      <fieldset disabled={active || !docked}>
        {stops.map((stop, i) => (
          <section className="stop" key={i}>
            <div className="stop-title">
              <strong>{i + 1}</strong>
              <select aria-label={'Stop ' + (i + 1)} value={stop.portId}
                onChange={event => changeStop(i, { portId: event.target.value as PortId })}>
                {known.map(id => <option key={id} value={id}>{ports[id].name}</option>)}
              </select>
              <button aria-label="Move stop up" disabled={!i} onClick={() => move(i, i-1)}><ArrowUp /></button>
              <button aria-label="Move stop down" disabled={i === stops.length-1} onClick={() => move(i, i+1)}><ArrowDown /></button>
              <button aria-label="Remove stop" disabled={stops.length === 2}
                onClick={() => setStops(stops.filter((_, n) => n !== i))}><X /></button>
            </div>
            {stop.actions.map(({ kind, good, quantity, limit }, n) => (
              <div className="fields" key={n}>
                <label>Order<select value={kind} onChange={event => {
                  const value = event.target.value as RouteAction['kind']
                  changeAction(i, n, { kind: value, limit: value === 'buy' ? 10 : 0 })
                }}>
                  <option value="buy">Buy</option><option value="sell">Sell</option>
                  <option value="load">Load</option><option value="unload">Unload</option>
                </select></label>
                <label>Good<select value={good} onChange={event => changeAction(i, n, { good: event.target.value as GoodId })}>
                  {goodIds(game.ship.cargo).map(id => <option key={id} value={id}>{goods[id].name}</option>)}
                </select></label>
                <label>Units<input type="number" min="1" value={quantity || ''}
                  onChange={event => changeAction(i, n, { quantity: Number(event.target.value) })} /></label>
                {kind !== 'unload' && <label>{kind === 'load' ? 'Reserve' : kind === 'buy' ? 'Max price' : 'Min price'}
                  <input type="number" min="0" value={limit} onChange={event => changeAction(i, n, { limit: Number(event.target.value) })} /></label>}
                <button aria-label="Remove order" onClick={() => changeStop(i, { actions: stop.actions.filter((_, j) => j !== n) })}><X /></button>
              </div>))}
            {!active && docked && <button disabled={stop.actions.length >= 20} onClick={() => changeStop(i, {
              actions: [...stop.actions, { kind: 'buy', good: 'grain', quantity: 10, limit: 10 }],
            })}>+ Add order</button>}
          </section>
        ))}
      </fieldset>
      {!active && <>
        <div className="actions">
          <button disabled={!docked || stops.length >= 20} onClick={() => setStops([...stops, {
            portId: known.find(id => id !== stops.at(-1)?.portId && id !== stops[0].portId) ?? known[0], actions: [],
          }])}>+ Add stop</button>
          <button className="sail" disabled={!docked} onClick={() => dispatch({ type: 'startRoute', stops })}>Start route</button>
        </div>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </GameWindow>
}
