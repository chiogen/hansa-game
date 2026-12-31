export const ticksPerDay = 30

export const goods = {
  grain: { name: 'Grain', slots: 1, basePrice: 10, targetStock: 20 },
  salt: { name: 'Salt', slots: 1, basePrice: 10, targetStock: 20 },
  lumber: { name: 'Lumber', slots: 1, basePrice: 10, targetStock: 20 },
} as const

export type GoodId = keyof typeof goods
export type Inventory = Record<string, number>

export const ports = {
  lubeck: {
    name: 'Lübeck',
    production: { grain: 4, lumber: 1, salt: 1 },
    consumption: { grain: 2, lumber: 3, salt: 3 },
  },
  wismar: {
    name: 'Wismar',
    production: { grain: 2, lumber: 1, salt: 5 },
    consumption: { grain: 2, lumber: 4, salt: 1 },
  },
  rostock: {
    name: 'Rostock',
    production: { grain: 1, lumber: 4, salt: 2 },
    consumption: { grain: 3, lumber: 2, salt: 2 },
  },
} as const satisfies Record<string, {
  name: string
  production: Inventory
  consumption: Inventory
}>

export type PortId = keyof typeof ports

export const lanes = {
  lubeckWismar: { ports: ['lubeck', 'wismar'], days: 1 },
  wismarRostock: { ports: ['wismar', 'rostock'], days: 1 },
  lubeckRostock: { ports: ['lubeck', 'rostock'], days: 1 },
} as const satisfies Record<string, { ports: [PortId, PortId], days: number }>

export type LaneId = keyof typeof lanes

export const hulls = {
  cog: { name: 'Merchant cog', capacity: 10, requiredCrew: 8 },
} as const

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
    cargo: { grain: 0, lumber: 0 },
  },
  knownLanes: ['lubeckRostock'],
  stocks: {
    lubeck: { grain: 30, lumber: 10 },
    rostock: { grain: 10, lumber: 30 },
  },
} as const satisfies Scenario

export const coastalTrade = {
  ...firstVoyage,
  id: 'coastal-trade',
  ship: { ...firstVoyage.ship, cargo: { grain: 0, lumber: 0, salt: 0 } },
  knownLanes: ['lubeckRostock', 'lubeckWismar', 'wismarRostock'],
  stocks: {
    lubeck: { grain: 30, lumber: 10, salt: 10 },
    rostock: { grain: 10, lumber: 30, salt: 20 },
    wismar: { grain: 20, lumber: 6, salt: 32 },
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
