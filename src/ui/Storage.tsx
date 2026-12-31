import { useState } from 'react'
import { goods, portIds, ports, type GoodId } from '../content/firstVoyage'
import { usedSlots, type GameState } from '../sim/newGame'
import { capacity, dailyRent, storageCapacity, type StorageCommand } from '../sim/warehouse'
import { ownedCapacity } from '../sim/town'
import { GameWindow } from './GameWindow'
import { goodIds } from './market'

interface StorageProps {
  game: GameState
  error?: string
  onClose: () => void
  dispatch: (command: StorageCommand) => void
}

export function Storage({ game, error, onClose, dispatch }: StorageProps) {
  const { location, cargo } = game.ship
  const portId = location.kind === 'docked' ? location.portId : undefined
  const warehouse = portId && game.warehouses[portId]
  const [good, setGood] = useState<GoodId>('grain')
  const [quantity, setQuantity] = useState(1)

  return <GameWindow title="Warehouses" onClose={onClose}
    help="Use Trade to buy or sell warehouse stock while docked. Transfers preserve purchase costs and earn no income. Unpaid rent is deducted from the next sale.">
    <div className="management">
      <p>Rent covers {capacity} slots for {dailyRent} coins on signing and each midnight.</p>
      {game.rentDue > 0 && <p>Rent outstanding · {game.rentDue} coins</p>}
      <table aria-label="Private stock">
        <thead><tr><th>Location</th>{goodIds(cargo).map(id => <th key={id}>{goods[id].name}</th>)}</tr></thead>
        <tbody>
          <tr><th>{game.ship.name}</th>{Object.entries(cargo).map(([id, n]) => <td key={id}>{n}</td>)}</tr>
          {game.otherShips.map(({ ship }) => <tr key={ship.id}>
            <th>{ship.name}</th>{goodIds(cargo).map(id => <td key={id}>{ship.cargo[id]}</td>)}
          </tr>)}
          {portIds(game.warehouses).map(id => <tr key={id}>
            <th>{ports[id].name}</th>{goodIds(cargo).map(g => <td key={g}>{game.warehouses[id]!.stock[g]}</td>)}
          </tr>)}
        </tbody>
      </table>
      {!portId ? <p>Dock to rent space or transfer cargo.</p> : <>
        {!warehouse?.rented && <button className="sail" onClick={() => dispatch({ type: 'rent', portId })}>Rent in {ports[portId].name} · {dailyRent} coins</button>}
        {warehouse && <>
          <h3>{ports[portId].name} · {usedSlots(warehouse.stock)} / {storageCapacity(game, portId)} slots</h3>
          <p>{ownedCapacity(game, portId)} owned · {warehouse.rented ? capacity : 0} rented</p>
          <div className="fields">
            <label>Good<select value={good} onChange={e => setGood(e.target.value as GoodId)}>
              {goodIds(cargo).map(id => <option key={id} value={id}>{goods[id].name}</option>)}
            </select></label>
            <label>Quantity<input type="number" min="1" value={quantity || ''} onChange={e => setQuantity(Number(e.target.value))} /></label>
          </div>
          <div className="actions">
            <button className="new-game" onClick={() => dispatch({ type: 'transfer', direction: 'unload', portId, good, quantity })}>Unload ship</button>
            <button className="new-game" onClick={() => dispatch({ type: 'transfer', direction: 'load', portId, good, quantity })}>Load ship</button>
          </div>
          <p>Buy and sell private stock under Trade → Warehouse.</p>
          {warehouse.rented && <button onClick={() => dispatch({ type: 'release', portId })}>Release warehouse</button>}
        </>}
        </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </GameWindow>
}
