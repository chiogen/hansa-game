import { useEffect, useRef } from 'react'
import { Anchor, Focus, Minus, Plus, Sailboat } from 'lucide-react'
import { ports } from '../content/firstVoyage'
import type { GameState } from '../sim/newGame'
import { createChart, type Selection } from '../world/chart'

import type { Bindings } from '../app/bindings'

interface MapProps {
  sandbox: boolean
  bindings: Bindings
  otherShips: GameState['otherShips']
  ship: GameState['ship']
  selected: Selection
  running: boolean
  fraction: () => number
  onSelect: (target: Selection) => void
  onUnavailable: () => void
}

export function BalticMap({ sandbox, bindings, ship, otherShips, selected, running, fraction, onSelect, onUnavailable }: MapProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lubeck = useRef<HTMLButtonElement>(null)
  const rostock = useRef<HTMLButtonElement>(null)
  const wismar = useRef<HTMLButtonElement>(null)
  const vessel = useRef<HTMLButtonElement>(null)
  const chart = useRef<ReturnType<typeof createChart>>(null)
  const { location } = ship

  useEffect(() => {
    const labels = { wismar: wismar.current ?? undefined, lubeck: lubeck.current!, rostock: rostock.current!, ship: vessel.current! }
    const view = createChart(canvas.current!, labels, { location, hullId: ship.hullId, others: otherShips.map(v => v.ship), selected, running, fraction, bindings })
    if (!view) {
      onUnavailable()
      return
    }
    chart.current = view
    return () => {
      chart.current = null
      view.dispose()
    }
  }, [])

  useEffect(() => {
    chart.current?.update({ location, hullId: ship.hullId, others: otherShips.map(v => v.ship), selected, running, fraction, bindings })
  }, [location, otherShips, selected, running, fraction, bindings])

  const description = selected === 'ship' && location.kind === 'sailing'
    ? 'Route from ' + ports[location.origin].name + ' to ' + ports[location.destination].name
    : 'Baltic coast'
  return (
    <div className="chart" role="region" aria-label="Baltic Sea map">
      <canvas ref={canvas} aria-label={description} />
      {(['lubeck', 'rostock'] as const).map(id => (
        <button className="chart-label port" ref={id === 'lubeck' ? lubeck : rostock} key={id}
          aria-label={'Select ' + ports[id].name} aria-pressed={selected === id} onClick={() => onSelect(id)}>
          <Anchor />{ports[id].name}
        </button>
      ))}
      {sandbox && <button className="chart-label port" ref={wismar} aria-label="Select Wismar"
        aria-pressed={selected === 'wismar'} onClick={() => onSelect('wismar')}><Anchor /> Wismar</button>}
      <button className="chart-label ship" ref={vessel} aria-label={'Select ' + ship.name}
        aria-pressed={selected === 'ship'} onClick={() => onSelect('ship')}>
        <Sailboat /> {ship.name}
      </button>
      <div className="map-tools">
        <button aria-label="Zoom in" onClick={() => chart.current?.changeZoom(1.25)}><Plus /></button>
        <button aria-label="Zoom out" onClick={() => chart.current?.changeZoom(0.8)}><Minus /></button>
        <button aria-label="Reset camera" title="Reset camera" onClick={() => chart.current?.reset()}><Focus /></button>
      </div>
    </div>
  )
}
