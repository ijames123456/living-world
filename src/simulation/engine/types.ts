import type { Activity } from '../human/activity'
import type { Memory } from '../memory/memory'
import type { RngState } from '../../shared/rng/rng'
import type { GridSize, TilePos } from '../../shared/utils/grid'
import type { SimConfig } from './config'

/**
 * Only grass is passable. A `tree` tile holds wood: a human beside it chops it, and the last
 * wood turns it into grass for good (D-073). `structure` is a tile under a solid shelter (D-077,
 * `config.solidShelters`); it never appears while that flag is off.
 */
export type Tile = 'grass' | 'tree' | 'rock' | 'water' | 'structure'

export interface TileMap extends GridSize {
  /** Row-major: index = y * width + x. */
  tiles: Tile[]
  /** Copied from `config.wrap` when the world is made or loaded (D-075). */
  wrap: boolean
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

export type Archetype = 'explorer' | 'settler' | 'social' | 'hunter' | 'caretaker' | 'loner'

export type NeedKind = 'hunger' | 'thirst' | 'energy' | 'social'

/** 0..100, where 100 is fully satisfied. */
export type Needs = Record<NeedKind, number>

/** Each trait is 0..1. */
export interface Traits {
  curiosity: number
  sociability: number
  diligence: number
  caution: number
  /** How far from home the human ranges (D-064). 0.5 is neutral, as are the two below. */
  courage: number
  /** Below 0.5 the human sometimes keeps a fact to itself (D-064). */
  generosity: number
  /** Willingness to gather wood and build (D-064). */
  patience: number
}

export interface Human {
  id: string
  identity: { name: string; archetype: Archetype; appearance: { colour: number } }
  personality: Traits
  needs: Needs
  position: TilePos
  /** `wood` is chopped from `tree` tiles (D-073) and spent on building a shelter (T-030b). */
  inventory: { food: number; wood: number }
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
  // Social events. actors[0] does the verb, actors[1] is the other human.
  /** [self, other]. */
  | { type: 'human.met'; data: Record<string, never> }
  /** [initiator, partner]. */
  | { type: 'human.invited'; data: Record<string, never> }
  /** [decliner, initiator]. */
  | { type: 'human.declined'; data: Record<string, never> }
  /** [initiator, partner]. */
  | { type: 'human.conversation_started'; data: Record<string, never> }
  /** [initiator, partner]. */
  | {
      type: 'human.conversed'
      data: {
        ticks: number
        /** False when a priority rule interrupted the conversation. */
        completed: boolean
        /** In actor order. */
        affinityChange: [number, number]
        /** What each side told, in actor order. Only present when knowledge transfer ran. */
        told?: [ToldOutcome, ToldOutcome]
      }
    }
  /** [hunter]. A deer became food (D-071). */
  | { type: 'human.hunted'; data: { animalId: string } }
  /** [speaker, listener]. A new fact told in a conversation (V2, D-053). */
  | { type: 'human.shared_knowledge'; data: { what: Discovery } }
  /** [listener, original speaker]. The listener saw a place it was told about. */
  | { type: 'human.confirmed_knowledge'; data: { what: Discovery } }
  /** [giver, receiver]. One food changed hands (D-069). */
  | { type: 'human.shared_food'; data: Record<string, never> }
  /** [builder]. A new shelter was finished (T-030b). */
  | { type: 'structure.built'; data: { structureId: string; pos: TilePos } }
)

/** Outside influence on the world. V1 has none: the Creator only observes. */
export type Command = never // NOSONAR S6564: named extension point that docs and V2 commands build on

export interface TickResult {
  events: SimEvent[]
}

/** A wild animal (T-031c). It wanders; nothing decides for it and it does not react to humans. */
export interface Animal {
  id: string
  kind: 'deer'
  pos: TilePos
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
  /** Absent when animals are off (`config.animals.enabled`). */
  animals?: Record<string, Animal>
  /** The animals' own random stream, so they never move `rng`. Present with `animals`. */
  animalRng?: RngState
  /**
   * Wood left in tree tiles that have been chopped but not felled, keyed by tile index
   * (D-073). Sparse: a tree not listed holds `config.woodPerTree`. Absent until the first chop.
   */
  treeWood?: Record<string, number>
}

export type { Activity } from '../human/activity'
export type { Experience, HumanMemory, Memory } from '../memory/memory'

/** What one speaker did when telling a fact (diagnostic, D-059). `candidates` 0 means nothing to tell. */
export interface ToldOutcome {
  /** How many facts the speaker could choose from. */
  candidates: number
  /** Kind of the fact told, or null when `candidates` is 0 or the speaker held it back (D-064). */
  kind: Discovery | null
  /** `new`, `unchanged` or `redundant` as returned by `storeHeard`; null when nothing was told. */
  result: 'new' | 'unchanged' | 'redundant' | null
}
