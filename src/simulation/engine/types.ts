import type { Activity } from '../human/activity'
import type { GroupLeaveReason } from '../memory/groupBelief'
import type { Memory } from '../memory/memory'
import type { RngState } from '../../shared/rng/rng'
import type { GridSize, TilePos } from '../../shared/utils/grid'
import type { SimConfig } from './config'

/**
 * Only grass is passable. A `tree` tile holds wood: a human beside it chops it, and the last
 * wood turns it into grass for good (D-073). `structure` is a tile under a solid shelter (D-080,
 * `config.solidShelters`); it never appears while that flag is off. `bush` is the tile of a solid
 * food bush (D-082, `config.solidBushes`), whether it has food or not.
 */
export type Tile = 'grass' | 'tree' | 'rock' | 'water' | 'structure' | 'bush'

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
  /**
   * Who built it, or null for the starting shelter and shelters from older saves: those stay open
   * to everyone (SHELTER_ACCESS.md R1). Data only; `config.shelterAccess` decides whether it matters.
   */
  builderId: string | null
  /** Upgrade level, 0 when new. Not read yet (SHELTER_ACCESS.md 4a). */
  level: number
  /**
   * Living humans the family let in (SHELTER_ACCESS.md 9.2), sorted by `compareIds`. Absent until
   * the first grant, so a world with `config.shelterAccess` off is unchanged.
   */
  guestIds?: string[]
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

export type Sex = 'male' | 'female'

export type DeathCause = 'old_age' | 'hunger' | 'thirst' | 'wolf' | 'removed'

/** Sex, age and health of a human in a population world (v2.2, D-081). */
export interface Life {
  sex: Sex
  /** Negative for founders, who start as adults. */
  bornTick: number
  /** Ticks from `bornTick` to death of old age. */
  lifespan: number
  hp: number
  /** Founders are 1. */
  generation: number
  motherId: string | null
  fatherId: string | null
  lastBirthTick: number | null
  /** Source of the last HP loss, for the cause of death. */
  lastHarm?: 'hunger' | 'thirst' | 'wolf'
  /** Last wolf attack. */
  lastAttackedTick?: number
}

/** Compact record of everyone ever born or created in a population world. */
export interface LifeRecord {
  id: string
  name: string
  sex: Sex
  colour: number
  archetype: Archetype
  generation: number
  motherId: string | null
  fatherId: string | null
  bornTick: number
  diedTick: number | null
  cause: DeathCause | null
}

export interface Population {
  /** The number that names the next human. */
  nextNumber: number
  records: Record<string, LifeRecord>
  /** The population's own random stream, so it never moves `rng`. */
  rng: RngState
}

export interface Human {
  id: string
  identity: { name: string; archetype: Archetype; appearance: { colour: number } }
  personality: Traits
  /** The birth value of `personality` (D-091). Present only when `config.traitDrift` is set. */
  innate?: Traits
  needs: Needs
  position: TilePos
  /** `wood` is chopped from `tree` tiles (D-073) and spent on building a shelter (T-030b). */
  inventory: { food: number; wood: number }
  memory: Memory
  activity: Activity
  status: { critical: NeedKind[]; speedMultiplier: number }
  /** Present only in a population world (`config.population`). */
  life?: Life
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
  /** [human]. A wolf hit a human resting outdoors (T-043 C4). `hp` is what is left, maybe 0 or less. */
  | { type: 'human.attacked'; data: { wolfId: string; hp: number } }
  /** [hunter]. A deer became food (D-071). */
  | { type: 'human.hunted'; data: { animalId: string } }
  /** [speaker, listener]. A new fact told in a conversation (V2, D-053). */
  | { type: 'human.shared_knowledge'; data: { what: Discovery; secondHand?: true } }
  /** [listener, original speaker]. The listener saw a place it was told about. */
  | { type: 'human.confirmed_knowledge'; data: { what: Discovery; secondHand?: true } }
  /** [giver, receiver]. One food changed hands (D-069). */
  | { type: 'human.shared_food'; data: Record<string, never> }
  /** [child, mother, father]. A child was born (v2.2, D-081). */
  | { type: 'human.born'; data: Record<string, never> }
  /** [dead]. A human died (v2.2, D-081). */
  | { type: 'human.died'; data: { cause: DeathCause; ageDays: number } }
  /** No human is left. */
  | { type: 'world.extinct'; data: Record<string, never> }
  /** [host, requester]. The family let the requester rest in a shelter (SHELTER_ACCESS.md 9.3). */
  | { type: 'human.shelter_granted'; data: { shelterId: string } }
  /** [host, requester]. The host said no to a request to rest in a shelter. */
  | { type: 'human.shelter_refused'; data: { shelterId: string } }
  /** [human]. A human who may rest in a shelter found it full (only with `config.shelterAccess`). */
  | { type: 'human.shelter_turned_away'; data: { shelterId: string } }
  // Groups (V3_COMMUNITIES.md section 7), only with `config.communities`. No event reports the end of one.
  /** [initiator, partner]. The two started a new group. */
  | { type: 'human.founded_group'; data: { groupId: string } }
  /** [newcomer, member]. */
  | { type: 'human.joined_group'; data: { groupId: string } }
  /** [initiator, partner]. The two broke away from the group they shared; no leave event is reported. */
  | { type: 'human.split_group'; data: { groupId: string; fromGroupId: string } }
  /** [human]. `moved`: it leaves to join or found another group. */
  | { type: 'human.left_group'; data: { groupId: string; reason: GroupLeaveReason } }
  /** [builder]. A new shelter was finished (T-030b). */
  | { type: 'structure.built'; data: { structureId: string; pos: TilePos } }
  // Creator events (V2.1, D-078). For the Creator's log only: inhabitants never read events.
  /** No actors. */
  | { type: 'creator.food_placed'; data: { resourceId: string; pos: TilePos; amount: number } }
  /** No actors. */
  | { type: 'creator.food_set'; data: { resourceId: string; from: number; to: number } }
  /** [human]. */
  | { type: 'creator.human_moved'; data: { from: TilePos; to: TilePos } }
  /** [human]. */
  | { type: 'creator.need_set'; data: { need: NeedKind; from: number; to: number } }
  /** [human]. */
  | { type: 'creator.trait_set'; data: { trait: keyof Traits; from: number; to: number } }
  /** [human]. */
  | { type: 'creator.human_added'; data: { pos: TilePos } }
  /** [human]. The death itself is `human.died` with cause `removed`. */
  | { type: 'creator.human_removed'; data: Record<string, never> }
)

/** Outside influence on the world (V2.1, D-078). Applied only between two ticks. */
export type Command =
  | { type: 'place_food'; pos: TilePos; amount: number }
  | { type: 'set_food'; resourceId: string; amount: number }
  | { type: 'move_human'; humanId: string; pos: TilePos }
  | { type: 'set_need'; humanId: string; need: NeedKind; value: number }
  | { type: 'set_trait'; humanId: string; trait: keyof Traits; value: number }
  | { type: 'add_human'; pos: TilePos; sex: Sex; archetype: Archetype }
  | { type: 'remove_human'; humanId: string }

/** Why a command is rejected. */
export type CommandError =
  | 'unknown_command'
  | 'population_off'
  | 'population_full'
  | 'bad_choice'
  | 'out_of_map'
  | 'not_grass'
  | 'outside_base'
  | 'in_shelter'
  | 'shelter_entry'
  | 'occupied'
  | 'bush_crowded'
  | 'someone_there'
  | 'unknown_resource'
  | 'not_food'
  | 'unknown_human'
  | 'unknown_need'
  | 'unknown_trait'
  | 'out_of_range'

/** One applied command. `tick` = ticks completed when it was applied. */
export interface CreatorRecord {
  seq: number
  tick: number
  command: Command
}

export interface CreatorLog {
  /** Applied commands, oldest first. */
  records: CreatorRecord[]
  /** Next `seq`. */
  nextSeq: number
  /** Tick the log started: 0 for new worlds. Replay needs 0. */
  since: number
}

export interface TickResult {
  events: SimEvent[]
}

/** A wild animal (T-031c). It wanders; nothing decides for it and it does not react to humans. */
export interface Animal {
  id: string
  kind: 'deer'
  pos: TilePos
}

/**
 * A wolf (T-043 C4). It wanders, chases a human resting outdoors nearby and bites it. It picks
 * its target again on every move, so it holds no target id.
 */
export interface Wolf {
  /** `wolf-1` to `wolf-n`, not from `nextId`. */
  id: string
  pos: TilePos
  /** Before this tick the wolf has eaten and only wanders; 0 for one that never bit. */
  satedUntil: number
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
  /** Absent unless `config.population` is set. */
  population?: Population
  /** Absent unless `config.wolves` is set (T-043 C4). */
  wolves?: Record<string, Wolf>
  /** The wolves' own random stream, so they never move `rng` or `animalRng`. Present with `wolves`. */
  wolfRng?: RngState
  creator: CreatorLog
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
