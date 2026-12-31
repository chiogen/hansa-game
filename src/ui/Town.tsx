import { useEffect, useRef, useState } from 'react'
import { Anchor, ArrowLeft, Hammer, MapPin, ScrollText, Warehouse } from 'lucide-react'
import { goodIds, goods, ports, ticksPerDay, type PortId } from '../content/firstVoyage'
import { lotIds, lots, lotPopulation, plans, buildings, type Building, type LotId } from '../content/town'
import type { GameState } from '../sim/newGame'
import { buildProblem, finishTick, ownedCapacity, type BuildCommand } from '../sim/town'
import type { WorkshopCommand } from '../sim/economy'
import { privateRecipes, workshopWage } from '../content/economy'
import { createTownView } from '../world/townView'

interface TownProps {
  game: GameState
  portId: PortId
  running: boolean
  speed: number
  leave: () => void
  yard: () => void
  storage: () => void
  report: () => void
  build: (command: BuildCommand | WorkshopCommand) => void
  error?: string
}

export function Town({ game, portId, running, speed, leave, yard, storage, report, build, error }: TownProps) {
  const town = game.towns[portId]
  const depot = game.warehouses[portId]
  const { location } = game.ship
  const docked = location.kind === 'docked' && location.portId === portId
  const [kind, setKind] = useState<Building>('warehouse')
  const plan = plans[kind]
  const nextPermit = buildings.find(key => town.reputation < plans[key].reputation)
  const recipe = kind === 'logging' || kind === 'sawmill' ? privateRecipes[kind] : undefined
  const unlocked = town.reputation >= plan.reputation
  const [placing, setPlacing] = useState(false)
  const [choice, setChoice] = useState<LotId>()
  const [hover, setHover] = useState<LotId>()
  const [fallback, setFallback] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof createTownView>>(null)
  const sites: Partial<Record<LotId, 'building' | Building>> = {}
  for (const id of lotIds) {
    const site = town.sites[id]
    if (site) sites[id] = game.tick >= finishTick(site) ? site.kind : 'building'
  }
  const available = lotIds.filter(id => !sites[id] && town.economy.population >= lotPopulation[id])
  const selected = choice && available.includes(choice) ? choice : undefined
  const reason = buildProblem(game, portId, selected ?? available[0], kind)
  const state = { sites, available, kind, running, speed, placing, preview: hover ?? selected }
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
      {!placing && <button className="yard-marker" onClick={yard}><Anchor /> Shipyard</button>}
      {fallback && <p>WebGL unavailable. Use the lot list to plan construction.</p>}
      {placing && available.map(id =>
        <button className="plot" data-lot={id} key={id} aria-label={'Select ' + lots[id].name} aria-pressed={selected === id}
          style={{ left: 'var(--'+id+'-x)', top: 'var(--'+id+'-y)' }}
          onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(undefined)}
          onFocus={() => setHover(id)} onBlur={() => setHover(undefined)}
          onClick={() => setChoice(id)}><MapPin /><span>{lots[id].name}</span></button>)}
      {!fallback && <div className="district-label">{title} · Waterfront</div>}
    </div>
    <aside className="architect">
      <h2><ScrollText /> Town charter</h2>
      <div className="charter"><strong>Reputation · {town.reputation}</strong>
        <span>{unlocked ? plan.name + ' permit granted' : plan.reputation - town.reputation + ' to permit'}</span>
      </div>
      <progress aria-label={plan.name + ' permit'} max={plan.reputation} value={Math.min(plan.reputation,town.reputation)} />
      <p>Each missing unit supplied earns one point. {nextPermit ? 'Next at ' + plans[nextPermit].reputation + ' · ' + buildings.filter(key => plans[key].reputation === plans[nextPermit].reputation).map(key => plans[key].name).join(' and ') : 'All permits earned.'}</p>
      {docked ? <p className="demand">{needs.length ? 'Needed today · ' + needs.map(id =>
        game.unmetDemand[portId][id] + ' ' + goods[id].name.toLowerCase()).join(', ') : 'No outstanding shortages today.'}</p>
        : <p className="demand">Dock in {title} to see current shortages.</p>}
      <button className="town-report" onClick={report}>Households &amp; production →</button>
      <h2><Hammer /> Architect</h2>
      <select aria-label="Building" value={kind} onChange={event => {
        cancel()
        setKind(event.target.value as Building)
      }}>
        {buildings.map(key => <option key={key} value={key}>{plans[key].name} · {plans[key].reputation} reputation</option>)}
      </select>
      <p>{plan.benefit}<br />{plan.coins} coins · {plan.lumber} stored lumber · {plan.days} days</p>
      {recipe && <p>Private stock · {recipe.workers} workers · {recipe.workers * workshopWage} coins per workday</p>}
      {town.economy.population < 110 && <p>New lots at 105 and 110 residents.</p>}
      {available.length === 0 ? <p>All available lots occupied.</p> : placing ? <>
        <p>{selected ? 'Selected lot · ' + lots[selected].name : 'Select a highlighted street lot.'}</p>
        <div className="build-actions">
          <button onClick={cancel}>Cancel</button>
          <button className="sail" disabled={!selected || !!reason} onClick={() => {
            if (selected) {
              build({ type: 'build', kind, portId, lot: selected })
              cancel()
            }
          }}>Confirm build</button>
        </div>
      </> : <button className="sail" disabled={!unlocked} onClick={() => setPlacing(true)}>
        <Warehouse /> Build {plan.name.toLowerCase()}</button>}
      {unlocked && available.length > 0 && reason && <p>{reason}</p>}
      {error && <p role="alert">{error}</p>}
      {lotIds.map(id => {
        const site = town.sites[id]
        if (!site) return null
        const { start } = site
        const remaining = finishTick(site) - game.tick
        const business = site.kind === 'logging' || site.kind === 'sawmill'
        const cycle = town.economy.cycles.find(c => c.lot === id)
        return <div key={id} className="project">
          <strong>{lots[id].name} · {plans[site.kind].name}</strong>
          {remaining > 0 ? <>
            <span>{(Math.ceil(remaining*10/ticksPerDay)/10).toFixed(1)} days left</span>
            <progress aria-label={lots[id].name + ' construction'} max={finishTick(site)-start} value={game.tick-start} />
          </> : business ? <>
            <span>{site.paused ? 'Paused' : !cycle || cycle.status === 'Paused' ? 'Scheduled' : cycle.status}</span>
            <button className="new-game" onClick={() => build({ type: 'toggleWorkshop', portId, lot: id })}>
              {site.paused ? 'Resume' : 'Pause'} {plans[site.kind].name.toLowerCase()}
            </button>
          </> : <span>{site.kind === 'warehouse' ? 'Open · +30 slots' : plans[site.kind].benefit}</span>}
        </div>
      })}
      <div className="town-stock">
        <p>{depot?.stock.logs ?? 0} logs · {depot?.stock.lumber ?? 0} lumber stored · {ownedCapacity(game, portId)} owned slots</p>
        {docked && <button className="new-game" onClick={storage}>Manage storage</button>}
      </div>
    </aside>
  </section>
}
