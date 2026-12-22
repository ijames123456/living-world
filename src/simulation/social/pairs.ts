/** Pure helpers shared by social decisions and the action phase. Nothing here touches the world. */
import { compareStrings } from '../../shared/utils/compare'

/**
 * Orders ids like `human-2` before `human-10`.
 * @param a First id.
 * @param b Second id.
 * @returns Negative when `a` sorts first, positive when `b` does, 0 when they are equal. A shorter id sorts first.
 */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || compareStrings(a, b)
}
