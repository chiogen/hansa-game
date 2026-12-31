import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Coins, Minus, Pause, Play, Plus, Scale, X } from 'lucide-react'
import { goods, ports, type PortId } from '../content/firstVoyage'
import type { GameState } from '../sim/newGame'
import { maxQuantity, quoteTrade, tradingProfit, unitPrice, type TradeCommand, type TradeOrder } from '../sim/trade'
import { GameDate, goodIcons, goodIds } from './market'

interface WindowProps {
  title: string
  icon: ReactNode
  children: ReactNode
  onClose: () => void
}

function MarketWindow({ title, icon, children, onClose }: WindowProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog ref={ref} className="market-window" aria-label={title} onCancel={onClose}>
      <div className="panel-heading">
        {icon}
        <h2>{title}</h2>
        <button aria-label="Close" onClick={onClose}><X /></button>
      </div>
      {children}
    </dialog>
  )
}

interface TradeProps {
  game: GameState
  portId: PortId
  paused: boolean
  error?: string
  onPause: () => void
  onClose: () => void
  onTrade: (command: TradeCommand) => void
}

function reportAge(date: string, today: string) {
  const days = (Date.parse(today) - Date.parse(date)) / 86400000
  return days === 0 ? 'today' : days === 1 ? '1 day ago' : days + ' days ago'
}

export function TradeWindow({ game, portId, paused, error, onPause, onTrade, onClose }: TradeProps) {
  const { ship } = game
  const [draft, setDraft] = useState(() => {
    const carried = goodIds.find(id => ship.cargo[id] > 0)
    const order: TradeOrder = {
      portId, shipId: ship.id, good: carried ?? goodIds[0],
      side: carried ? 'sell' : 'buy', quantity: carried ? ship.cargo[carried] : 1,
    }
    return { order, initial: quoteTrade(game, order) }
  })
  const { order, initial } = draft
  const { side, good, quantity } = order
  const buying = side === 'buy'
  const stock = game.stocks[portId][good]
  const quote = quoteTrade(game, order)
  const max = maxQuantity(game, order)
  const changed = initial.ok && quote.ok && initial.total !== quote.total
  const action = buying ? 'Buy' : 'Sell'
  const otherPorts = (Object.keys(game.reports) as PortId[]).filter(id => id !== portId)

  function edit(changes: Partial<TradeOrder>) {
    const next = { ...order, ...changes }
    if (changes.side || changes.good) {
      next.quantity = next.side === 'buy' ? 1 : ship.cargo[next.good] || 1
    }
    setDraft({ order: next, initial: quoteTrade(game, next) })
  }

  return (
    <MarketWindow title={'Trade in ' + ports[portId].name} icon={<Scale />} onClose={onClose}>
      <div className="ticket">
        <div className="balance">
          <span><Coins /> {game.cash} coins</span>
          <button onClick={onPause} aria-label={paused ? 'Resume' : 'Pause'}>
            <GameDate date={game.date} />{paused ? <Play /> : <Pause />}
          </button>
        </div>
        <div className="switch" role="group" aria-label="Trade action">
          <button aria-pressed={buying} onClick={() => edit({ side: 'buy' })}>Buy</button>
          <button aria-pressed={!buying} onClick={() => edit({ side: 'sell' })}>Sell</button>
        </div>
        <div className="commodities" role="group" aria-label="Goods">
          {goodIds.map(id => (
            <button key={id} aria-pressed={id === good} onClick={() => edit({ good: id })}>
              <img src={goodIcons[id]} alt="" />
              <span>{goods[id].name}
                <small>{game.stocks[portId][id]} in port · {ship.cargo[id]} aboard</small>
              </span>
            </button>
          ))}
        </div>
        <div className="order-size">
          <label htmlFor="quantity">Quantity</label>
          <button aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => edit({ quantity: quantity - 1 })}>
            <Minus />
          </button>
          <input id="quantity" type="number" inputMode="numeric" min="1" step="1"
            value={quantity || ''} onChange={event => edit({ quantity: Number(event.target.value) })} />
          <button aria-label="Increase quantity" disabled={quantity >= max} onClick={() => edit({ quantity: quantity + 1 })}>
            <Plus />
          </button>
          <button disabled={!max} onClick={() => edit({ quantity: max })}>Max</button>
        </div>

        {quote.ok ? (
          <dl className="quote">
            <div><dt>First unit</dt><dd>{unitPrice(good, stock, side)} coins</dd></div>
            <div><dt>Average per unit</dt><dd>{(quote.total / quantity).toFixed(2)} coins</dd></div>
            <div><dt>Next unit after order</dt><dd>{quote.nextPrice === null ? 'Sold out' : quote.nextPrice + ' coins'}</dd></div>
            <div><dt>Free slots after order</dt><dd>{quote.freeSlots}</dd></div>
            {!buying && <>
              <div><dt>Purchase cost</dt><dd>{quote.costBasis} coins</dd></div>
              <div><dt>Trading profit</dt><dd><Profit amount={quote.total - quote.costBasis} /></dd></div>
            </>}
          </dl>
        ) : <p className="warning" role="alert">{quote.reason}</p>}

        {otherPorts.map(id => {
          const { date, stock } = game.reports[id]
          const opposite = buying ? 'sell' : 'buy'
          const price = unitPrice(good, stock[good], opposite)
          return (
            <div key={id} className="observation">
              <strong>{ports[id].name}</strong> · <GameDate date={date} /> ({reportAge(date, game.date)})<br />
              {stock[good]} {goods[good].name.toLowerCase()} in stock · {!buying && stock[good] === 0
                ? 'Sold out' : (buying ? 'Sell' : 'Buy') + ' one for ' + price + ' coins'}
            </div>
          )
        })}
        {changed && <p className="warning" role="alert">Price changed from {initial.total} to {quote.total} coins. Review the new total.</p>}
        {error && !changed && quote.ok && <p role="alert">{error}</p>}
        <button className="sail execute" disabled={!quote.ok} onClick={() => {
          if (quote.ok) onTrade({ type: 'trade', order, expectedTotal: quote.total })
        }}>
          {changed ? 'Confirm new total' : action + ' ' + (quantity || 0) + ' ' + goods[good].name.toLowerCase()}
          {quote.ok && <span><Coins /> {quote.total} coins</span>}
        </button>
      </div>
    </MarketWindow>
  )
}

function Profit({ amount }: { amount: number }) {
  return <span className={amount < 0 ? 'consumed' : 'profit'}>{amount > 0 ? '+' : ''}{amount} coins</span>
}

export function LedgerWindow({ game, onClose }: { game: GameState, onClose: () => void }) {
  const profit = tradingProfit(game.ledger)
  return (
    <MarketWindow title="Trade ledger" icon={<BookOpen />} onClose={onClose}>
      <div className="accounts">
        <dl className="quote">
          <div><dt>Trading profit</dt><dd><Profit amount={profit} /></dd></div>
          <div><dt>Operating costs</dt><dd>{game.operatingCosts} coins</dd></div>
          <div><dt>Net profit</dt><dd><Profit amount={profit - game.operatingCosts} /></dd></div>
        </dl>
        <p>Profit counts sold goods only. Partial sales use the average purchase cost.</p>
        {!game.ledger.length && <p>No trades yet. Use Trade while docked to buy your first cargo.</p>}
        <ol>
          {game.ledger.slice().reverse().map((entry, index) => (
            <li key={game.ledger.length - index}>
              <div>
                <strong>{entry.side === 'buy' ? 'Bought' : 'Sold'} {entry.quantity} {goods[entry.good].name.toLowerCase()}</strong>
                <strong>{entry.side === 'buy' ? '−' : '+'}{entry.total} coins</strong>
              </div>
              <div>
                <span>{ports[entry.portId].name} · <GameDate date={entry.date} /></span>
                <span>Balance {entry.cashAfter}</span>
              </div>
              {entry.side === 'sell' && <div>
                <span>Cost {entry.costBasis} coins</span>
                <span>Profit <Profit amount={entry.total - entry.costBasis} /></span>
              </div>}
            </li>
          ))}
        </ol>
      </div>
    </MarketWindow>
  )
}
