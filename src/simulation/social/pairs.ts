/** Pure helpers shared by social decisions and the action phase. Nothing here touches the world. */
import { compareStrings } from '../../shared/utils/compare'

/** Orders ids like `human-2` before `human-10`. */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || compareStrings(a, b)
}
