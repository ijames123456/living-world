/** Pure helpers shared by social decisions and the action phase. Nothing here touches the world. */
import type { TilePos } from '../../shared/utils/grid'

/** Orders ids like `human-2` before `human-10`. */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
}

export const manhattan = (a: TilePos, b: TilePos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
