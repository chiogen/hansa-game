export const ticksPerDay = 30

export const goods = {
  grain: { name: 'Grain', slots: 1, basePrice: 10, targetStock: 20 },
  salt: { name: 'Salt', slots: 1, basePrice: 10, targetStock: 20 },
  logs: { name: 'Logs', slots: 1, basePrice: 6, targetStock: 12 },
  cloth: { name: 'Cloth', slots: 1, basePrice: 14, targetStock: 12 },
  lumber: { name: 'Lumber', slots: 1, basePrice: 10, targetStock: 20 },
} as const

export type GoodId = keyof typeof goods
export type Inventory = Record<string, number>

export const ports = {
  lubeck: {
    name: 'Lübeck',
    yields: { grain: 4, lumber: 1, salt: 1 },
    basket: { grain: 2, lumber: 3, salt: 3 },
  },
  wismar: {
    name: 'Wismar',
    yields: { grain: 2, lumber: 1, salt: 5 },
    basket: { grain: 2, lumber: 4, salt: 1 },
  },
  rostock: {
    name: 'Rostock',
    yields: { grain: 1, lumber: 4, salt: 2 },
    basket: { grain: 3, lumber: 2, salt: 2 },
  },
} as const satisfies Record<string, {
  name: string
  yields: Inventory
  basket: Inventory
}>

export type PortId = keyof typeof ports

export const lanes = {
  lubeckWismar: { ports: ['lubeck', 'wismar'], days: 1 },
  wismarRostock: { ports: ['wismar', 'rostock'], days: 1 },
  lubeckRostock: { ports: ['lubeck', 'rostock'], days: 1 },
} as const satisfies Record<string, { ports: [PortId, PortId], days: number }>

export type LaneId = keyof typeof lanes

export const hulls = {
  cog: { name: 'Merchant cog', capacity: 10, requiredCrew: 8, crossing: 30, wear: 3, coins: 125, lumber: 8, days: 4 },
  snaikka: { name: 'Snaikka', capacity: 7, requiredCrew: 5, crossing: 20, wear: 5, coins: 80, lumber: 5, days: 3 },
} as const

export type HullId = keyof typeof hulls

export interface Scenario {
  id: string
  startDate: string
  cash: number
  ship: {
    id: string
    name: string
    hullId: keyof typeof hulls
    portId: PortId
    cargo: Inventory
  }
  knownLanes: readonly LaneId[]
  stocks: Record<string, Inventory>
}

export const firstVoyage = {
  id: 'first-voyage',
  startDate: '1370-05-01',
  cash: 100,
  ship: {
    id: 'seewind',
    name: 'Seewind',
    hullId: 'cog',
    portId: 'lubeck',
    cargo: { grain: 0, lumber: 0, logs: 0, cloth: 0 },
  },
  knownLanes: ['lubeckRostock'],
  stocks: {
    lubeck: { grain: 30, lumber: 10, logs: 12, cloth: 12 },
    rostock: { grain: 10, lumber: 30, logs: 12, cloth: 12 },
  },
} as const satisfies Scenario

export const coastalTrade = {
  ...firstVoyage,
  id: 'coastal-trade',
  ship: { ...firstVoyage.ship, cargo: { grain: 0, lumber: 0, salt: 0, logs: 0, cloth: 0 } },
  knownLanes: ['lubeckRostock', 'lubeckWismar', 'wismarRostock'],
  stocks: {
    lubeck: { grain: 30, lumber: 10, salt: 10, logs: 12, cloth: 12 },
    rostock: { grain: 10, lumber: 30, salt: 20, logs: 12, cloth: 12 },
    wismar: { grain: 20, lumber: 6, salt: 32, logs: 12, cloth: 12 },
  },
} as const satisfies Scenario

export const scenarios: Record<string, Scenario> = {
  [firstVoyage.id]: firstVoyage,
  [coastalTrade.id]: coastalTrade,
}

export const goodIds = (inventory: Inventory) => Object.keys(inventory) as GoodId[]
export const portIds = (markets: Record<string, unknown>) => Object.keys(markets) as PortId[]
export function emptyInventory(inventory: Inventory): Inventory {
  return Object.fromEntries(goodIds(inventory).map(id => [id, 0]))
}
