/**
 * One human per work tile (D-080, T-042 P5), behind `config.exclusiveSpots`. Who holds which tile
 * is rebuilt at the start of every action phase from the humans themselves; nothing here is saved.
 *
 * Only working tiles are exclusive: walkers pass through others freely. Deer are not counted, and
 * neither is a human resting in a shelter, whom the shelter's capacity handles. A solid shelter's
 * entry tile is never held, so the door always stays free. A solid bush (D-082) is gathered from
 * beside it, so it is held as well: one gatherer per bush, whichever side it stands on.
 */
import { manhattan, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import { hasExclusiveSpots, hasSolidBushes, hasSolidShelters } from '../engine/config'
import type { Human, WorldState } from '../engine/types'
import { idle, type Activity } from '../human/activity'
import { listHumans, listStructures } from '../selectors'
import { entryOf } from './shelters'
import { isPassable } from './validate'

/** Activities that hold the tile they are done on. */
const WORK_KINDS: ReadonlySet<Activity['kind']> = new Set<Activity['kind']>([
  'drink',
  'gather',
  'gather_wood',
  'eat',
  'rest',
  'socialize',
  'converse',
  'share_food',
  'hunt',
  'build',
])

/**
 * Activities whose work needs the very tile reached: a human pushed off it stops instead of
 * working from beside it. Others check their own place each tick (water, tree, partner, deer).
 */
const TILE_BOUND_KINDS: ReadonlySet<Activity['kind']> = new Set<Activity['kind']>(['gather', 'build'])

/**
 * Whether `human` rests outdoors: a rest under way with no shelter. On its first tick a rest may
 * still get into a shelter. A human inside a solid shelter stands on its entry tile, so this is
 * judged by the activity, never by the position. Wolves bite only such a human (T-043 C4, A6).
 *
 * @param human The human to look at.
 * @returns True for a rest under way outdoors.
 */
export function restsOutdoors({ activity }: Pick<Human, 'activity'>): boolean {
  return activity.kind === 'rest' && activity.workTicks > 0 && activity.targetId === null
}

/**
 * Whether `human` holds the tile it stands on: it works there with nothing left to walk. A rest
 * holds only once it is under way outside a shelter (`restsOutdoors`).
 *
 * @param human The human to look at.
 * @returns True when the human holds its tile.
 */
export function holdsSpot(human: Pick<Human, 'activity'>): boolean {
  const { kind, path } = human.activity
  if (path.length > 0 || !WORK_KINDS.has(kind)) return false
  return kind !== 'rest' || restsOutdoors(human)
}

/**
 * Whether `human` walks to a tile it will hold on arrival. A rest walks to a shelter, so never.
 *
 * @param human The human to look at.
 * @returns True for such a walker.
 */
function walksToHold({ activity }: Pick<Human, 'activity'>): boolean {
  return activity.path.length > 0 && activity.kind !== 'rest' && WORK_KINDS.has(activity.kind)
}

/**
 * Map indexes of the entry tiles of solid shelters; empty while shelters are not solid.
 *
 * @param world The world whose shelters are read.
 * @returns A new set of indexes.
 */
export function entryTiles(world: WorldState): Set<number> {
  const entries = new Set<number>()
  if (!hasSolidShelters(world.config)) return entries
  for (const structure of listStructures(world)) {
    const entry = entryOf(world.map, structure)
    if (entry) entries.add(toIndex(world.map, entry))
  }
  return entries
}

/** Who holds which tile during one action phase. */
export class WorkSpots {
  private readonly holders = new Map<number, Human>()
  private readonly entries: ReadonlySet<number>
  /** Solid bushes only (D-082): who gathers which bush, by bush id. */
  private readonly bushes = new Map<string, Human>()
  private readonly solidBushes: boolean

  /**
   * Of humans holding the same tile, the one whose activity started first keeps it; ties go to
   * the smaller id. A newcomer is one that took up work on a tile another was already using.
   *
   * @param world The world whose humans and shelters are read; it is kept for later calls.
   */
  constructor(private readonly world: WorldState) {
    this.entries = entryTiles(world)
    this.solidBushes = hasSolidBushes(world.config)
    for (const human of listHumans(world)) {
      if (!holdsSpot(human)) continue
      this.holdBush(human)
      const index = this.indexOf(human.position)
      if (this.entries.has(index)) continue
      const held = this.holders.get(index)
      if (!held || human.activity.startedTick < held.activity.startedTick) this.holders.set(index, human)
    }
  }

  /**
   * Records a gatherer of a solid bush; of two, the one whose activity started first keeps it.
   *
   * @param human A human that holds its tile; ignored unless it gathers a solid bush.
   */
  private holdBush(human: Human): void {
    const id = gatheredBush(human, this.solidBushes)
    if (id === null) return
    const held = this.bushes.get(id)
    if (!held || human.activity.startedTick < held.activity.startedTick) this.bushes.set(id, human)
  }

  /**
   * Whether a walker must not take `next` as its last step: someone works there, or it is a door.
   *
   * @param human The walker.
   * @param next The tile of its last step.
   * @returns True when the walker must stop before `next`.
   */
  blocks(human: Human, next: TilePos): boolean {
    if (!walksToHold(human)) return false
    const index = this.indexOf(next)
    if (this.entries.has(index)) return true
    const holder = this.holderOf(index)
    return holder !== undefined && holder !== human
  }

  /**
   * A walker that has just arrived takes its tile, so a later walker this tick stops before it.
   *
   * @param human The walker that has arrived; recorded as holder only if the tile is free.
   */
  arrived(human: Human): void {
    if (!holdsSpot(human)) return
    const index = this.indexOf(human.position)
    if (!this.entries.has(index) && !this.holderOf(index)) this.holders.set(index, human)
  }

  /**
   * Before a human works this tick. Returns false when it must not work: it was pushed off a
   * tile-bound job, had nowhere to step, or lost a solid bush to another gatherer. Humans that hold
   * nothing go on as before.
   *
   * @param human The human about to work. It may be moved or set idle.
   * @returns True when it may work now.
   */
  settle(human: Human): boolean {
    return !holdsSpot(human) || (this.claim(human) && this.claimBush(human))
  }

  /**
   * One gatherer per solid bush (D-082): a human gathering a bush that another gathers from
   * another side stops where it stands, with no event, and decides again. Returns whether it may
   * work now.
   *
   * @param human A working human; set idle when it must not work.
   * @returns True when it may work now.
   */
  private claimBush(human: Human): boolean {
    const id = gatheredBush(human, this.solidBushes)
    if (id === null) return true
    const holder = this.bushes.get(id)
    if (holder === undefined || holder === human || gatheredBush(holder, true) !== id) {
      this.bushes.set(id, human)
      return true
    }
    human.activity = idle(this.world.tick)
    return false
  }

  /**
   * Takes the human's tile, or, when another holds it or it is a shelter's entry tile, steps to
   * a free tile: one that stays beside its partner if there is one, else the first free neighbour
   * in `neighbors4` order (up, right, down, left). With none free the human stops. Returns whether
   * it may work now.
   *
   * @param human The human claiming. Its position may change and it may be set idle.
   * @returns True when it holds a tile and may work now. A tile-bound job that was moved returns false.
   */
  claim(human: Human): boolean {
    const index = this.indexOf(human.position)
    const holder = this.holderOf(index)
    if (!this.entries.has(index) && (holder === undefined || holder === human)) {
      this.holders.set(index, human)
      return true
    }
    const free =
      this.besidePartner(human) ??
      neighbors4(this.world.map, human.position).find((pos) => this.isFree(pos))
    if (!free) {
      human.activity = idle(this.world.tick)
      return false
    }
    human.position = { ...free }
    if (TILE_BOUND_KINDS.has(human.activity.kind)) {
      human.activity = idle(this.world.tick)
      return false
    }
    this.holders.set(this.indexOf(free), human)
    return true
  }

  /**
   * A free tile beside the partner or deer the human is next to, one diagonal step away. No
   * neighbour of the human can be beside it: two tiles side by side share no neighbour.
   *
   * @param human The human that needs a new tile.
   * @returns The tile, or undefined when there is none.
   */
  private besidePartner({ position, activity }: Human): TilePos | undefined {
    const id = activity.targetId ?? ''
    const partner = this.world.humans[id]?.position ?? this.world.animals?.[id]?.pos
    if (!partner || manhattan(this.world.map, position, partner) !== 1) return undefined
    return neighbors4(this.world.map, partner).find(
      (pos) => pos.x !== position.x && pos.y !== position.y && this.isFree(pos),
    )
  }

  /**
   * Whether a human may be moved to `pos`: grass, not a shelter's entry tile and held by nobody.
   * @param pos A position on the map.
   * @returns True when the tile is free.
   */
  private isFree(pos: TilePos): boolean {
    const index = this.indexOf(pos)
    return isPassable(this.world.map, pos) && !this.entries.has(index) && this.holderOf(index) === undefined
  }

  /**
   * The human holding tile `index` now; a claim whose holder stopped or left is dropped.
   *
   * @param index Tile index.
   * @returns The holder, or undefined.
   */
  private holderOf(index: number): Human | undefined {
    const holder = this.holders.get(index)
    if (!holder) return undefined
    if (holdsSpot(holder) && this.indexOf(holder.position) === index) return holder
    this.holders.delete(index)
    return undefined
  }

  /**
   * The map index of `pos`.
   * @param pos A position on the map.
   * @returns The tile index.
   */
  private indexOf(pos: TilePos): number {
    return toIndex(this.world.map, pos)
  }
}

/**
 * The bush a working human gathers while bushes are `solid` (D-082), or null.
 *
 * @param human The human to look at.
 * @param solid Whether bushes are solid.
 * @returns The bush id, or null.
 */
function gatheredBush(human: Human, solid: boolean): string | null {
  const { kind, targetId } = human.activity
  return solid && kind === 'gather' && holdsSpot(human) ? targetId : null
}

/**
 * The work tiles for this action phase, or undefined while `exclusiveSpots` is off.
 *
 * @param world The world at the start of the action phase.
 * @returns A new `WorkSpots`, or undefined.
 */
export function createWorkSpots(world: WorldState): WorkSpots | undefined {
  return hasExclusiveSpots(world.config) ? new WorkSpots(world) : undefined
}
