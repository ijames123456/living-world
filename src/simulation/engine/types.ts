import type { Activity } from '../human/activity'
import type { Memory } from '../memory/memory'
import type { RngState } from '../../shared/rng/rng'
import type { GridSize, TilePos } from '../../shared/utils/grid'
import type { SimConfig } from './config'

/** Only grass is passable. */
export type Tile = 'grass' | 'tree' | 'rock' | 'water'

export interface TileMap extends GridSize {
  /** Row-major: index = y * width + x. */
  tiles: Tile[]
}

export interface FoodNode {
  id: string
  kind: 'food'
  pos: TilePos
  amount: number
  capacity: number
  /** Ticks counted towards the next regrown unit. */
  regrowProgress: number
}

/** A lake. It never runs out (D-010). */
export interface WaterNode {
  id: string
  kind: 'water'
  pos: TilePos
  /** Reachable tiles next to the water, where a human can drink. */
  accessTiles: TilePos[]
}

export type ResourceNode = FoodNode | WaterNode

export interface Shelter {
  id: string
  kind: 'shelter'
  /** Top-left tile. */
  pos: TilePos
  size: number
}

export type Structure = Shelter

export type Archetype = 'explorer' | 'settler' | 'social'

export type NeedKind = 'hunger' | 'thirst' | 'energy' | 'social'

/** 0..100, where 100 is fully satisfied. */
export type Needs = Record<NeedKind, number>

/** Each trait is 0..1. */
export interface Traits {
  curiosity: number
  sociability: number
  diligence: number
  caution: number
}

export interface Human {
  id: string
  identity: { name: string; archetype: Archetype; appearance: { colour: number } }
  personality: Traits
  needs: Needs
  position: TilePos
  inventory: { food: number }
  memory: Memory
  activity: Activity
  status: { critical: NeedKind[]; speedMultiplier: number }
}

export type Discovery = 'water' | 'food' | 'shelter'

export type SimEvent = { tick: number; actors: string[] } & (
  | { type: 'human.need_critical'; data: { need: NeedKind } }
  | { type: 'human.discovered'; data: { what: Discovery } }
  | { type: 'human.ate'; data: { hunger: number } }
  | { type: 'human.drank'; data: { thirst: number } }
  | { type: 'human.rested'; data: { sheltered: boolean } }
  | { type: 'human.found_empty'; data: { placeId: string } }
)

/** Outside influence on the world. V1 has none: the Creator only observes. */
export type Command = never

export interface TickResult {
  events: SimEvent[]
}

export interface WorldState {
  version: 1
  seed: number
  rng: RngState
  tick: number
  config: SimConfig
  map: TileMap
  resources: Record<string, ResourceNode>
  structures: Record<string, Structure>
  spawnPoints: TilePos[]
  humans: Record<string, Human>
  nextId: number
}

export type { Activity } from '../human/activity'
export type { Memory } from '../memory/memory'
