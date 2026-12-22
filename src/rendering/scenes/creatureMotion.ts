/**
 * Where a deer or a wolf was before its last step, kept by the renderer so that it can slide
 * between tiles. Read from the world only; nothing here affects the simulation.
 */
import { axisDelta, type TilePos } from '../../shared/utils/grid'

export interface CreatureMotion {
  readonly from: TilePos
  readonly to: TilePos
  /** The tick in which the step was seen. */
  readonly tick: number
}

/**
 * Follows a creature from one drawn frame to the next. Only a step to a tile beside the last one
 * slides; anything further is drawn where it is.
 *
 * @param previous - The motion of the last frame, absent for a new creature.
 * @param position - The tile the creature is on now.
 * @param tick - The current tick.
 * @param map - The size of the map and whether its edges join.
 * @returns The motion to draw.
 */
export function followCreature(
  previous: CreatureMotion | undefined,
  position: TilePos,
  tick: number,
  map: { width: number; height: number; wrap: boolean },
): CreatureMotion {
  const last = previous?.to
  if (previous && last?.x === position.x && last.y === position.y) return previous
  const to = { x: position.x, y: position.y }
  if (!last) return { from: to, to, tick }
  const dx = axisDelta(last.x, to.x, map.width, map.wrap)
  const dy = axisDelta(last.y, to.y, map.height, map.wrap)
  return { from: Math.abs(dx) + Math.abs(dy) === 1 ? last : to, to, tick }
}

/**
 * The side a creature faces after being seen on a new tile, however far that is from the last one:
 * at high speeds several steps pass between two drawn frames, and it still has to turn.
 *
 * @param last - The tile it was last seen on.
 * @param position - The tile it is on now.
 * @param facesLeft - The way it faced until now.
 * @param map - The size of the map and whether its edges join.
 * @returns Whether it faces left; unchanged without a sideways move.
 */
export function turnedLeft(
  last: TilePos,
  position: TilePos,
  facesLeft: boolean,
  map: { width: number; wrap: boolean },
): boolean {
  const dx = axisDelta(last.x, position.x, map.width, map.wrap)
  return dx === 0 ? facesLeft : dx < 0
}
