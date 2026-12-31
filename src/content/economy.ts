import { ports, type GoodId, type Inventory, type PortId } from './firstVoyage'

export const forestLimit = 90
export const regrowth = 5
export const workshopWage = 2
export const municipalLimit = 60

export interface Recipe {
  name: string
  days: number
  workers: number
  source?: string
  trees?: number
  input?: { good: GoodId, units: number }
  output: { good: GoodId, units: number }
}

export const privateRecipes: Record<'logging' | 'sawmill', Recipe> = {
  logging: { name: 'Logging camp', days: 1, workers: 2, trees: 3, output: { good: 'logs', units: 3 } },
  sawmill: { name: 'Sawmill', days: 2, workers: 2, input: { good: 'logs', units: 3 }, output: { good: 'lumber', units: 4 } },
}

// Municipal crews take an extra shift after a short delivery. Local yields
// determine the normal size of a batch. All wood must pass through the mill.
export function municipalRecipes(id: PortId, stock: Inventory, missing: Inventory): Recipe[] {
  const { yields } = ports[id]
  const extra = (good: GoodId) => missing[good] > 0 ? 7 : 0
  const lumber = yields.lumber + extra('lumber')
  const recipes: Recipe[] = [
    { name: 'Farm', days: 1, workers: 4, source: 'Fields', output: { good: 'grain', units: yields.grain + extra('grain') } },
    { name: 'Logging camp', days: 1, workers: 4, trees: lumber, output: { good: 'logs', units: lumber } },
    { name: 'Sawmill', days: 1, workers: 4, input: { good: 'logs', units: lumber }, output: { good: 'lumber', units: lumber } },
    { name: 'Weavers', days: 1, workers: 3, source: 'Flax fields', output: { good: 'cloth', units: 1 + extra('cloth') } },
  ]
  if ('salt' in stock) recipes.push({
    name: 'Salt pans', days: 1, workers: 2, source: 'Brine', output: { good: 'salt', units: yields.salt + extra('salt') },
  })
  return recipes
}
