/** Where a human calls home: a known shelter, its group's home (V3) or its birthplace (D-066). */
import { compareStrings } from '../../shared/utils/compare'
import { distance, toIndex, toPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { Memory, Place } from './memory'

/** The group home a human settles around, and how far a shelter may lie from it to be home. */
export interface SettledHome {
  pos: TilePos
  radius: number
}

/**
 * The home of the human's group, as far as it moves the human's own home: with `settle` on, and
 * only for a tile the human has seen itself, so nobody is sent somewhere unknown.
 * @param memory The human's memory.
 * @param size Map dimensions and whether its edges join.
 * @param config Whether communities settle, and the roam radius.
 * @returns The group home and the radius around it, or undefined when nothing changes.
 */
export function settledHome(
  memory: Memory,
  size: GridSize,
  config: Pick<SimConfig, 'communities'> & { ai: Pick<SimConfig['ai'], 'roamRadius'> },
): SettledHome | undefined {
  const home = memory.group?.home
  if (!config.communities?.settle || !home || memory.tiles[toIndex(size, home)] === null) return undefined
  return { pos: home, radius: config.ai.roamRadius }
}

/**
 * Centre tile of a remembered shelter.
 * @param pos Top-left tile of the shelter.
 * @param size Side length in tiles, 1 if absent.
 * @returns The centre position.
 */
export function shelterCentre({ pos, size }: Pick<Place, 'pos' | 'size'>): TilePos {
  const half = Math.floor((size ?? 1) / 2)
  return { x: pos.x + half, y: pos.y + half }
}

/**
 * The human's home shelter: the remembered shelter whose centre is nearest to `from`, ties to the
 * smaller id. The choice does not depend on the order in which shelters were learned (T-030c).
 * A settled human measures from its group home instead, and only within the radius around it.
 * @param memory The human's memory.
 * @param size Map dimensions and whether its edges join.
 * @param from Position distances are measured from when not settled.
 * @param settled The group home, from `settledHome`.
 * @returns The home shelter's remembered place, or null.
 */
export function homeShelter(memory: Memory, size: GridSize, from: TilePos, settled?: SettledHome): Place | null {
  const at = settled?.pos ?? from
  let best: { id: string; place: Place; d: number } | null = null
  for (const [id, place] of Object.entries(memory.places)) {
    if (place.kind !== 'shelter') continue
    const d = distance(size, at, shelterCentre(place))
    if (settled && d > settled.radius) continue
    if (!best || d < best.d || (d === best.d && compareStrings(id, best.id) < 0)) best = { id, place, d }
  }
  return best?.place ?? null
}

/**
 * The area a human calls home: the home shelter, else the group home it settles around, else the
 * place it was born (D-066). A tile remembered under a solid shelter (D-080) is replaced by the
 * nearest remembered grass tile.
 * @param memory The human's memory.
 * @param grid Map dimensions and whether its edges join.
 * @param from Position used to choose the home shelter.
 * @param settled The group home, from `settledHome`.
 * @returns The top-left tile and size of the home area, or null with no home at all.
 */
export function homeArea(
  memory: Memory,
  grid: GridSize,
  from: TilePos,
  settled?: SettledHome,
): { pos: TilePos; size: number } | null {
  const shelter = homeShelter(memory, grid, from, settled)
  if (shelter) return { pos: shelter.pos, size: shelter.size ?? 1 }
  const tile = settled?.pos ?? memory.origin
  if (!tile) return null
  if (memory.tiles[toIndex(grid, tile)] !== 'structure') return { pos: tile, size: 1 }
  const near = nearestGrass(memory, grid, tile)
  return near ? { pos: near, size: 1 } : null
}

/**
 * The remembered grass tile nearest to `pos`; ties go to the first in map order.
 * @param memory The human's memory.
 * @param grid Map dimensions and whether its edges join.
 * @param pos Position distances are measured from.
 * @returns The nearest remembered grass tile, or null if none is remembered.
 */
function nearestGrass(memory: Memory, grid: GridSize, pos: TilePos): TilePos | null {
  let best: TilePos | null = null
  let bestDistance = Infinity
  for (let index = 0; index < memory.tiles.length; index++) {
    if (memory.tiles[index] !== 'grass') continue
    const at = toPos(grid, index)
    const d = distance(grid, pos, at)
    if (d < bestDistance) {
      best = at
      bestDistance = d
    }
  }
  return best
}
