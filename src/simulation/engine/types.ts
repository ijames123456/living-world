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
  nextId: number
}
