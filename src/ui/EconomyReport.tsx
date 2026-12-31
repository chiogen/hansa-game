import { goods, goodIds, type Inventory } from '../content/firstVoyage'
import { forestLimit, regrowth, workshopWage } from '../content/economy'
import { lots } from '../content/town'
import type { Economy } from '../sim/economy'

function basket(items: Inventory) {
  return goodIds(items).filter(id => items[id]).map(id => items[id] + ' ' + goods[id].name.toLowerCase()).join(' · ')
}

function signed(n: number) {
  return (n > 0 ? '+' : '') + n
}

export function EconomyReport({ day, production }: { day: Economy, production: boolean }) {
  const target = Math.min(100, Math.round((day.supply*3 + day.employment*2)/5) + day.amenities)
  return <section className="economy-report">
    {!production ? <>
    <h3>People and work</h3>
    <dl className="quote">
      <div><dt>Population / beds</dt><dd>{day.population} / {day.beds}</dd></div>
      <div><dt>Migration today</dt><dd>{signed(day.migration)}</dd></div>
      <div><dt>Happiness</dt><dd>{day.happiness}% ({signed(day.change)})</dd></div>
      <div><dt>Needs met</dt><dd>{day.supply}%</dd></div>
      <div><dt>Employed</dt><dd>{day.employed} / {day.workers} · {day.employment}%</dd></div>
      <div><dt>Well bonus</dt><dd>+{day.amenities}</dd></div>
      <div><dt>Wages · your share</dt><dd>{day.wages} · {day.payroll} coins</dd></div>
    </dl>
    <p>Happiness moves a quarter of the way toward a target of {target}% based on supply (60%), employment (40%) and wells. Each week one person can move in at 80% or leave below 60%.</p>
    <h3>Household demand</h3>
    <p>{day.residents} laborers · {basket(day.laborBasket)}</p>
    <p>{day.merchants} merchants · {basket(day.merchantBasket)}</p>
    <p>Merchants order cloth at 30 coins of town wages. Laborers join them at 45. Private jobs pay {workshopWage} coins per worker per workday.</p>
    <p className="demand">Unfilled at midnight · {basket(day.missing) || 'None'}</p>
    </> : <>
    <h3>Production</h3>
    <p>Forest · {day.forest} / {forestLimit} trees · +{regrowth} daily</p>
    <p>Town crews use the market and expand the next batch after a shortage. Private crews use your warehouse.</p>
    {day.cycles.map(cycle => <div className="cycle" key={cycle.lot ?? cycle.name}>
      <strong>{cycle.name} · {cycle.lot ? lots[cycle.lot].name : 'Town'}</strong>
      <span>{cycle.recipe}</span>
      <span>{cycle.workers} workers · {cycle.days} {cycle.days === 1 ? 'day' : 'days'}</span>
      <b>{cycle.status}</b>
    </div>)}
    </>}
  </section>
}
