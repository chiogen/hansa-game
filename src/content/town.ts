// Local coordinates are shared by the scene, the frontage previews and saves.
// The positive Z axis points towards the water.
export const lots = {
  mill: { name: 'Mill Lane', x: -9, z: -1, facing: 0 },
  market: { name: 'Market Street', x: 2, z: -1, facing: 0 },
  quay: { name: 'East Quay', x: 9, z: 4.3, facing: Math.PI },
  west: { name: 'West Gate', x: -13.6, z: -1, facing: 0 },
  east: { name: 'East Gate', x: 13, z: -1, facing: 0 },
} as const

export type LotId = keyof typeof lots
export const lotIds = Object.keys(lots) as LotId[]
export const plans = {
  warehouse: { name: 'Warehouse', reputation: 2, lumber: 4, coins: 30, days: 2, slots: 30, benefit: '30 permanent slots' },
  house: { name: 'House', reputation: 3, lumber: 3, coins: 20, days: 2, beds: 12, benefit: 'Room for 12 more residents' },
  logging: { name: 'Logging camp', reputation: 4, lumber: 3, coins: 25, days: 2, benefit: '3 trees → 3 logs daily' },
  sawmill: { name: 'Sawmill', reputation: 4, lumber: 5, coins: 35, days: 3, benefit: '3 logs → 4 lumber every 2 days' },
  well: { name: 'Public well', reputation: 6, lumber: 4, coins: 40, days: 3, benefit: '+5 happiness target' },
} as const
export type Building = keyof typeof plans
export const buildings = Object.keys(plans) as Building[]
export const lotPopulation: Record<LotId, number> = { mill: 0, market: 0, quay: 0, west: 105, east: 110 }
