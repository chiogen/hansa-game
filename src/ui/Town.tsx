import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Hammer, MapPin, ScrollText, Warehouse } from 'lucide-react'
import { goodIds, goods, ports, ticksPerDay, type PortId } from '../content/firstVoyage'
import { lotIds, lots, warehousePlan as plan, type LotId } from '../content/town'
import type { GameState } from '../sim/newGame'
import { buildProblem, buildTicks, ownedCapacity, type BuildCommand } from '../sim/town'
import { createTownView } from '../world/townView'

interface TownProps {
  game: GameState
  portId: PortId
  running: boolean
  speed: number
  leave: () => void
  storage: () => void
  build: (command: BuildCommand) => void
  error?: string
}

export function Town({ game, portId, running, speed, leave, storage, build, error }: TownProps) {
  const town = game.towns[portId]
  const depot = game.warehouses[portId]
  const { location } = game.ship
  const docked = location.kind === 'docked' && location.portId === portId
  const unlocked = town.reputation >= plan.reputation
  const [placing, setPlacing] = useState(false)
  const [choice, setChoice] = useState<LotId>()
  const [hover, setHover] = useState<LotId>()
  const [fallback, setFallback] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof createTownView>>(null)
  const sites: Partial<Record<LotId, 'building' | 'open'>> = {}
  for (const id of lotIds) {
    const start = town.sites[id]
    if (start !== undefined) sites[id] = game.tick-start >= buildTicks ? 'open' : 'building'
  }
  const available = lotIds.filter(id => !sites[id])
  const selected = choice && !sites[choice] ? choice : undefined
  const reason = buildProblem(game, portId, selected ?? available[0])
  const state = { sites, running, speed, placing, preview: hover ?? selected }
  const needs = goodIds(game.unmetDemand[portId]).filter(id => game.unmetDemand[portId][id])
  const title = ports[portId].name

  useEffect(() => {
    const scene = createTownView(canvas.current!, portId, state)
    if (!scene) { setFallback(true); return }
    view.current = scene
    return () => { view.current = null; scene.dispose() }
  }, [portId])
  useEffect(() => { view.current?.update(state) })

  function cancel() {
    setChoice(undefined)
    setHover(undefined)
    setPlacing(false)
  }

  return <section className="district" aria-label={title + ' town'}>
    <div className={'town-scene' + (fallback ? ' town-fallback' : '')}>
      <canvas ref={canvas} aria-label={title + ' streets, workshops, homes and shipyard'} />
      <button className="back-map" onClick={leave}><ArrowLeft /> Sea map</button>
      {fallback && <p>WebGL unavailable. Use the lot list to plan construction.</p>}
      {placing && available.map(id =>
        <button className="plot" key={id} aria-label={'Select ' + lots[id].name} aria-pressed={selected === id}
          style={{ left: 'var(--'+id+'-x)', top: 'var(--'+id+'-y)' }}
          onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(undefined)}
          onFocus={() => setHover(id)} onBlur={() => setHover(undefined)}
          onClick={() => setChoice(id)}><MapPin /><span>{lots[id].name}</span></button>)}
      {!fallback && <div className="district-label">{title} · Waterfront</div>}
    </div>
    <aside className="architect">
      <h2><ScrollText /> Town charter</h2>
      <div className="charter"><strong>Reputation · {town.reputation}</strong>
        <span>{unlocked ? 'Warehouse permit granted' : plan.reputation - town.reputation + ' to permit'}</span>
      </div>
      <progress aria-label="Warehouse permit" max={plan.reputation} value={Math.min(plan.reputation,town.reputation)} />
      <p>Sell goods the town ran short of today. Each missing unit filled earns one point.</p>
      {docked ? <p className="demand">{needs.length ? 'Needed today · ' + needs.map(id =>
        game.unmetDemand[portId][id] + ' ' + goods[id].name.toLowerCase()).join(', ') : 'No outstanding shortages today.'}</p>
        : <p className="demand">Dock in {title} to see current shortages.</p>}
      <h2><Hammer /> Architect</h2>
      <p>Warehouse · {plan.slots} permanent slots<br />{plan.coins} coins · {plan.lumber} stored lumber · {plan.days} days</p>
      {available.length === 0 ? <p>All waterfront lots occupied.</p> : placing ? <>
        <p>{selected ? 'Selected lot · ' + lots[selected].name : 'Select a highlighted street lot.'}</p>
        <div className="build-actions">
          <button onClick={cancel}>Cancel</button>
          <button className="sail" disabled={!selected || !!reason} onClick={() => {
            if (selected) {
              build({ type: 'buildWarehouse', portId, lot: selected })
              cancel()
            }
          }}>Confirm build</button>
        </div>
      </> : <button className="sail" disabled={!unlocked} onClick={() => setPlacing(true)}>
        <Warehouse /> Build warehouse</button>}
      {unlocked && available.length > 0 && reason && <p>{reason}</p>}
      {error && <p role="alert">{error}</p>}
      {lotIds.map(id => {
        const start = town.sites[id]
        if (start === undefined) return null
        const remaining = buildTicks - (game.tick - start)
        return <div key={id} className="project">
          <strong>{lots[id].name}</strong>
          {remaining > 0 ? <>
            <span>{(Math.ceil(remaining*10/ticksPerDay)/10).toFixed(1)} days left</span>
            <progress aria-label={lots[id].name + ' construction'} max={buildTicks} value={game.tick-start} />
          </> : <span>Open · +{plan.slots} slots</span>}
        </div>
      })}
      <div className="town-stock">
        <p>{depot?.stock.lumber ?? 0} lumber stored · {ownedCapacity(game, portId)} owned slots</p>
        {docked && <button className="new-game" onClick={storage}>Manage storage</button>}
      </div>
    </aside>
  </section>
}
