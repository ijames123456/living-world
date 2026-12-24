/** Which picture to show. Pure choices: nothing here draws, and nothing affects the simulation. */
import type { Tile } from '../../simulation/engine/types'
import type { Facing } from './pixels'

/**
 * The items not drawn yet, by id: a new id can sort before an old one (`shelter-100`
 * before `shelter-99`), so a count of drawn items would not find it.
 *
 * @param items - All the items.
 * @param drawn - The ids already drawn.
 * @returns The items whose id is not in `drawn`.
 */
export function notDrawn<T extends { id: string }>(items: readonly T[], drawn: ReadonlySet<string>): T[] {
  return items.filter((item) => !drawn.has(item.id))
}

/**
 * Tiles in `trees` (indices drawn as trees) that are no longer `tree` in `tiles`: trees felled
 * since the last call (D-073). They are removed from `trees`, so each is returned once; a
 * tile only ever changes from tree to grass.
 *
 * @param trees - Indices of the tiles drawn as trees; felled ones are removed from it.
 * @param tiles - The tiles of the map now.
 * @returns The indices of the felled trees.
 */
export function changedTreeTiles(trees: Set<number>, tiles: readonly Tile[]): number[] {
  const changed: number[] = []
  for (const index of trees) {
    if (tiles[index] !== 'tree') changed.push(index)
  }
  for (const index of changed) trees.delete(index)
  return changed
}

/**
 * Direction of a step; `previous` is kept when the human stands still.
 *
 * @param from - The position stepped from.
 * @param to - The position stepped to.
 * @param previous - The facing so far.
 * @returns The new facing.
 */
export function facingOf(
  from: { x: number; y: number },
  to: { x: number; y: number },
  previous: Facing,
): Facing {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (dx === 0 && dy === 0) return previous
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}
