import { emptyInventory, goodIds, goods, portIds, ports, ticksPerDay, type Inventory, type PortId } from '../content/firstVoyage'
import { forestLimit, municipalLimit, municipalRecipes, privateRecipes, regrowth, workshopWage, type Recipe } from '../content/economy'
import { lotIds, type LotId } from '../content/town'
import { usedSlots, type GameState } from './newGame'
import { storageCapacity } from './warehouse'
import { countBuilt, finishTick, housing } from './town'
import type { GameEvent } from './simulation'
import type { CommandResult } from './commands'

export interface Cycle {
  name: string
  lot?: LotId
  workers: number
  days: number
  recipe: string
  status: string
}

export interface Economy {
  population: number
  beds: number
  happiness: number
  forest: number
  workers: number
  employed: number
  wages: number
  payroll: number
  residents: number
  merchants: number
  laborBasket: Inventory
  merchantBasket: Inventory
  produced: Inventory
  consumed: Inventory
  missing: Inventory
  supply: number
  employment: number
  amenities: number
  change: number
  migration: number
  cycles: Cycle[]
}

export type WorkshopCommand = { type: 'toggleWorkshop', portId: PortId, lot: LotId }

export function toggleWorkshop(game: GameState, { portId, lot }: WorkshopCommand): CommandResult {
  const town = game.towns[portId]
  const site = town?.sites[lot]
  if (!site || !Object.hasOwn(privateRecipes, site.kind) || finishTick(site) > game.tick) {
    return { ok: false, reason: 'Choose a finished workshop.' }
  }
  const sites = { ...town.sites, [lot]: { ...site, paused: !site.paused } }
  return { ok: true, state: { ...game, towns: { ...game.towns, [portId]: { ...town, sites } } } }
}

function amount({ good, units }: Recipe['output']) {
  return units + ' ' + (good === 'logs' && units === 1 ? 'log' : goods[good].name.toLowerCase())
}

function describe(recipe: Recipe) {
  const { trees, source, input, output } = recipe
  const from = trees ? trees + (trees === 1 ? ' tree' : ' trees') : input ? amount(input) : source
  return from + ' → ' + amount(output)
}

// Laborers prioritize staples and fuel. Merchant families also order fine cloth
// when wages cover basic needs. Baskets are whole daily market lots.
function households(id: PortId, stock: Inventory, population: number, wages: number) {
  const { basket } = ports[id]
  const merchants = Math.floor(population / 5)
  const residents = population - merchants
  const laborBasket = emptyInventory(stock)
  const merchantBasket = emptyInventory(stock)
  laborBasket.grain = Math.max(1, Math.round((basket.grain-1)*residents/80)) + Math.max(0, Math.floor((residents-80)/8))
  laborBasket.lumber = Math.max(1, Math.round((basket.lumber-1)*residents/80))
  merchantBasket.grain = Math.ceil(merchants/25)
  merchantBasket.lumber = Math.ceil(merchants/25)
  if ('salt' in stock) {
    laborBasket.salt = Math.round((basket.salt-1)*residents/80)
    merchantBasket.salt = Math.ceil(merchants/25)
  }
  merchantBasket.cloth = Math.min(Math.ceil(merchants/25), Math.floor(wages/30))
  if (wages >= 45) laborBasket.cloth = 1
  return { residents, merchants, laborBasket, merchantBasket }
}

export function initialEconomy(id: PortId, stock: Inventory): Economy {
  const produced = emptyInventory(stock)
  const consumed = emptyInventory(stock)
  const recipes = municipalRecipes(id, stock, {})
  const employed = 26 + recipes.reduce((sum, recipe) => sum + recipe.workers, 0)
  const baskets = households(id, stock, 100, employed)
  for (const good of goodIds(stock)) consumed[good] = baskets.laborBasket[good] + baskets.merchantBasket[good]
  for (const { output, input } of recipes) {
    produced[output.good] += output.units
    if (input) consumed[input.good] += input.units
  }
  return {
    population: 100, beds: 112, happiness: 70, forest: forestLimit, workers: 50, employed, wages: employed, payroll: 0,
    ...baskets, produced, consumed, missing: emptyInventory(stock), supply: 100,
    employment: employed*2, amenities: 0, change: 0, migration: 0,
    cycles: recipes.map(r => ({ name: r.name, workers: r.workers, days: r.days, recipe: describe(r), status: 'Scheduled' })),
  }
}

// Work on a private copy of each port. Resolve local industries before household
// purchases, then publish the same report to any ship at the dock.
function runPort(game: GameState, id: PortId, events: GameEvent[]): GameState {
  const town = game.towns[id]
  const prior = town.economy
  const stock = { ...game.stocks[id] }
  const depot = game.warehouses[id] && structuredClone(game.warehouses[id])
  const produced = emptyInventory(stock)
  const consumed = emptyInventory(stock)
  const missing = emptyInventory(stock)
  const sites = { ...town.sites }
  const workers = Math.floor(prior.population/2)
  let forest = Math.min(forestLimit, prior.forest + regrowth)
  let employed = 0, payroll = 0, dockJobs = 0
  const cycles: Cycle[] = []

  function runCycle(recipe: Recipe, lot?: LotId) {
    const { name, workers, days } = recipe
    const status = work(recipe, lot)
    cycles.push({ name, lot, workers, days, recipe: describe(recipe), status })
  }

  function work(recipe: Recipe, lot?: LotId) {
    const { input, output, trees, days, workers: needed } = recipe
    const site = lot && sites[lot]
    const inventory = lot ? depot?.stock : stock
    if (site?.paused) return 'Paused'
    if (!inventory) return 'No private storage'
    if (workers-employed < needed) return 'Not enough workers'
    if (trees && forest < trees) return 'Forest needs time to regrow'
    if (input && inventory[input.good] < input.units) return 'Missing ' + goods[input.good].name.toLowerCase()
    const space = lot ? storageCapacity(game, id) - usedSlots(inventory) + (input?.units ?? 0)
      : municipalLimit - inventory[output.good]
    if (space < output.units) {
      if (!lot) dockJobs += 2
      return 'Output storage full'
    }
    if (lot && game.cash - payroll < needed * workshopWage) return 'Cannot pay wages'
    employed += needed
    if (lot && site) {
      payroll += needed * workshopWage
      const worked = site.worked + 1
      sites[lot] = { ...site, worked: worked % days }
      if (worked < days) return 'Working · day ' + worked + ' of ' + days
    }
    if (trees) forest -= trees
    let basis = 0
    if (input) {
      if (lot && depot) {
        basis = Math.round(depot.cost[input.good] * input.units / inventory[input.good])
        depot.cost[input.good] -= basis
      } else consumed[input.good] += input.units
      inventory[input.good] -= input.units
    }
    inventory[output.good] += output.units
    if (lot && depot) depot.cost[output.good] += basis
    else produced[output.good] += output.units
    return 'Made ' + amount(output)
  }

  for (const recipe of municipalRecipes(id, stock, game.unmetDemand[id])) runCycle(recipe)
  // Twenty-six fixed municipal service jobs, then private workshops in lot order.
  employed = Math.min(workers, employed + 26)
  // Idle export crews can take dock work when their stores are full.
  employed = Math.min(workers, employed + dockJobs)
  const municipalPay = employed
  for (const lot of lotIds) {
    const site = sites[lot]
    if (!site || (site.kind !== 'logging' && site.kind !== 'sawmill') || game.tick < finishTick(site) + ticksPerDay) continue
    runCycle(privateRecipes[site.kind], lot)
  }
  const wages = municipalPay + payroll
  const baskets = households(id, stock, prior.population, wages)
  let wanted = 0, unfilled = 0
  for (const good of goodIds(stock)) {
    const demand = baskets.laborBasket[good] + baskets.merchantBasket[good]
    const filled = Math.min(stock[good], demand)
    stock[good] -= filled
    consumed[good] += filled
    wanted += demand
    missing[good] = demand - filled
    unfilled += missing[good]
    if (missing[good]) events.push({ type: 'shortage', portId: id, good, missing: missing[good] })
  }
  const supply = Math.round(100*(wanted-unfilled)/wanted)
  const employment = Math.round(100*employed/workers)
  const amenities = 5*countBuilt(town, game.tick, 'well')
  const target = Math.min(100, Math.round((supply*3 + employment*2)/5) + amenities)
  const happiness = Math.round((prior.happiness*3 + target)/4)
  const beds = housing(town, game.tick)
  const weekly = game.tick % (ticksPerDay*7) === 0
  const migration = !weekly ? 0 : happiness >= 80 && prior.population < beds ? 1 :
    happiness < 60 && prior.population > 20 ? -1 : 0
  const economy = {
    ...baskets, beds, produced, consumed, missing, cycles, workers, employed, wages, payroll, forest,
    supply, employment, amenities, happiness, migration, change: happiness-prior.happiness,
    population: prior.population + migration,
  }
  return {
    ...game, cash: game.cash-payroll, operatingCosts: game.operatingCosts+payroll,
    spending: { ...game.spending, payroll: game.spending.payroll+payroll },
    stocks: { ...game.stocks, [id]: stock }, unmetDemand: { ...game.unmetDemand, [id]: { ...missing } },
    warehouses: depot ? { ...game.warehouses, [id]: depot } : game.warehouses,
    towns: { ...game.towns, [id]: { ...town, economy, sites } },
  }
}

export function updateMarkets(game: GameState, events: GameEvent[]) {
  for (const id of portIds(game.stocks)) game = runPort(game, id, events)
  return game
}
