import type {
  Archetype,
  CommandError,
  Experience,
  Human,
  LifeRecord,
  Sex,
  SimEvent,
} from '../simulation/engine/types'
import type { TilePos } from '../shared/utils/grid'
import type { CommunitySummary, GroupOrigin } from '../simulation/communityView'
import type { HeardView, Knowledge, Relationship } from '../simulation/selectors'
import type { WorldSummary } from '../simulation/worldStatus'
import type { Speed } from './SimulationClock'

/** Camera zoom levels are the whole numbers in this range, so pixel art stays sharp (D-077). */
export const ZOOM_MIN = 1
export const ZOOM_MAX = 4
export const DEFAULT_ZOOM = 2

/** What a click on the map does: pick a human (`select`) or issue a Creator command (V2.1, D-078). */
export type ToolMode = 'select' | 'place_food' | 'move_human' | 'add_human'

/** Sex and archetype of the next human the `add_human` tool puts on the map. */
export interface Newcomer {
  sex: Sex
  archetype: Archetype
}

/** Why the tile under the pointer cannot take the current tool. */
export type TileProblem = CommandError | 'no_human'

/** The bush picked on the map, for the Creator's bush editor. */
export interface BushView {
  id: string
  amount: number
  capacity: number
}

/** A simulation event with the store's sequence number, for React keys. */
export type LoggedEvent = SimEvent & { id: number }

/** The group one human believes it is in (V3). */
export interface GroupView extends GroupOrigin {
  /** The tick this human founded or joined it. */
  sinceTick: number
  /** Whom it believes to be in it, itself not listed. */
  memberIds: string[]
}

/** A human as the UI sees it. Raw memory is left out to keep snapshots small. */
export type HumanView = Omit<Human, 'memory'> & {
  knowledge: Knowledge
  relationships: Relationship[]
  heard: HeardView[]
  /** Null in no group; absent with communities off. */
  group?: GroupView | null
  /** Cloned, oldest first. */
  experiences: Experience[]
}

/** What React renders. A new copy is made on every change. */
export interface Snapshot {
  seed: number
  tick: number
  paused: boolean
  speed: Speed
  /** Ticks per second the world really runs, in units of 1x. Null while paused or not measured yet. */
  effectiveSpeed: number | null
  humans: HumanView[]
  /** Everyone ever born or created, by id. Empty without a population. */
  records: Readonly<Record<string, LifeRecord>>
  /** Most HP a human can have; 100 without a population. */
  hpMax: number
  /** Ticks a human stays alarmed after a wolf bite; absent without wolves. */
  alarmTicks?: number
  /** Names of the living and the dead, by id. */
  names: Readonly<Record<string, string>>
  selectedHumanId: string | null
  tool: ToolMode
  newcomer: Newcomer
  tileProblem: TileProblem | null
  bush: BushView | null
  /** The camera follows the selected human. */
  following: boolean
  /** Camera zoom level, `ZOOM_MIN`..`ZOOM_MAX`. */
  zoom: number
  /** Oldest first, at most the store's event capacity. */
  events: readonly LoggedEvent[]
  worldStatus: WorldSummary
  /** Absent with communities off. */
  communities?: CommunitySummary
}

/** A square of tiles for the camera to centre on. */
export interface CameraFocus {
  pos: TilePos
  size: number
}
