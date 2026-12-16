/** Shelter geometry and who is inside (D-077). All derived; nothing here is saved. */
import { wrapPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Human, Structure, WorldState } from '../engine/types'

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

/** Humans resting inside `shelterId` now, `self` left out. Only those past their first rest tick count. */
export function occupantsOf(world: WorldState, shelterId: string, self?: Human): number {
  let count = 0
  for (const other of Object.values(world.humans)) {
    const { kind, workTicks, targetId } = other.activity
    if (other !== self && kind === 'rest' && workTicks > 0 && targetId === shelterId) count++
  }
  return count
}
