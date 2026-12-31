// Local coordinates are shared by the scene, the frontage previews and saves.
// The positive Z axis points towards the water.
export const lots = {
  mill: { name: 'Mill Lane', x: -9, z: -1, facing: 0 },
  market: { name: 'Market Street', x: 2, z: -1, facing: 0 },
  quay: { name: 'East Quay', x: 9, z: 4.3, facing: Math.PI },
} as const

export type LotId = keyof typeof lots
export const lotIds = Object.keys(lots) as LotId[]
export const warehousePlan = { reputation: 2, lumber: 4, coins: 30, days: 2, slots: 30 }
