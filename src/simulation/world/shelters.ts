/** Shelter geometry and who is inside (D-080). All derived; nothing here is saved. */
import { toIndex, wrapPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import { hasSolidShelters } from '../engine/config'
import type { Human, Structure, Tile, TileMap, WorldState } from '../engine/types'
import { blockArea } from './structures'

type Area = Pick<Structure, 'pos' | 'size'>

/** The door tile: the middle of the south side, as in the art. It is part of the shelter. */
export function doorOf({ pos, size }: Area): TilePos {
  return { x: pos.x + Math.floor(size / 2), y: pos.y + size - 1 }
}

/**
 * The tile outside the door, where a human steps in. Folded across a joined edge (D-075);
 * null when it is off a map with hard edges.
 */
export function entryOf(grid: GridSize, area: Area): TilePos | null {
  const door = doorOf(area)
  return wrapPos(grid, { x: door.x, y: door.y + 1 })
}

/** The shelter `human` rests in now, or null. Only a human past its first rest tick is in. */
function restingIn({ activity }: Pick<Human, 'activity'>): string | null {
  const { kind, workTicks, targetId } = activity
  return kind === 'rest' && workTicks > 0 ? targetId : null
}

/** Humans resting inside `shelterId` now, `self` left out. Only those past their first rest tick count. */
export function occupantsOf(world: WorldState, shelterId: string, self?: Human): number {
  let count = 0
  for (const other of Object.values(world.humans)) {
    if (other !== self && restingIn(other) === shelterId) count++
  }
  return count
}

/**
 * Inside a solid shelter (D-080): hidden from others' percepts and out of their reach, so it
 * cannot be invited, talked to or given food. Always false while `solidShelters` is off, where a
 * human resting in a shelter stays in view as before. Choosing any other activity takes it out.
 */
export function isInside(world: Pick<WorldState, 'config'>, human: Pick<Human, 'activity'>): boolean {
  return hasSolidShelters(world.config) && restingIn(human) !== null
}

/**
 * The one-tile ring round `area`, row by row from the top-left, folded across joined edges
 * (D-075); null where a tile is off a map with hard edges. The entry tile is one of them.
 */
export function ringOf(grid: GridSize, { pos, size }: Area): (TilePos | null)[] {
  const ring: (TilePos | null)[] = []
  for (let y = pos.y - 1; y <= pos.y + size; y++) {
    for (let x = pos.x - 1; x <= pos.x + size; x++) {
      const inside = x >= pos.x && y >= pos.y && x < pos.x + size && y < pos.y + size
      if (!inside) ring.push(wrapPos(grid, { x, y }))
    }
  }
  return ring
}

/**
 * The extra rule for a solid shelter's site (D-080): every ring tile is on the map and `grass`
 * in `tiles`, and the entry tile is not in `bushes`, so the door can always be reached.
 */
export function ringFits(
  grid: GridSize,
  tiles: readonly (Tile | null)[],
  bushes: ReadonlySet<number>,
  area: Area,
): boolean {
  for (const tile of ringOf(grid, area)) {
    if (!tile || tiles[toIndex(grid, tile)] !== 'grass') return false
  }
  const entry = entryOf(grid, area)
  return entry !== null && !bushes.has(toIndex(grid, entry))
}

/** Map indexes of the shelter's own tiles. A shelter never straddles the seam (D-075). */
export function footprintOf(grid: GridSize, area: Area): number[] {
  const tiles = new Set<number>()
  blockArea(tiles, grid, area, 0)
  return [...tiles]
}

/** Makes the shelter's tiles `structure` on the map, so nobody walks through it (D-080). */
export function stampShelter(map: TileMap, area: Area): void {
  for (const index of footprintOf(map, area)) map.tiles[index] = 'structure'
}

/** The shelter whose entry tile is `tile`, if any. Two shelters never share one (D-080). */
export function shelterEnteredFrom(world: WorldState, tile: TilePos): Structure | null {
  for (const structure of Object.values(world.structures)) {
    const entry = entryOf(world.map, structure)
    if (entry?.x === tile.x && entry.y === tile.y) return structure
  }
  return null
}
