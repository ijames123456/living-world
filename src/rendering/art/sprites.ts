/** Which picture to show. Pure choices: nothing here draws, and nothing affects the simulation. */
import type { Tile } from '../../simulation/engine/types'
import type { Facing } from './pixels'

/** Tiny Town sheet: index = row * 12 + column. */
export const SHEET_COLUMNS = 12
export const SHEET_TILES = 132

const PACK = { grass: 0, grassTuft: 1, grassFlower: 2, bush: 5, pine: 28, tree: 16 }

/** Tiles composed at load time, appended after the pack's own. */
export const COMPOSED = {
  water: SHEET_TILES,
  rock: SHEET_TILES + 1,
  pine: SHEET_TILES + 2,
  berryBush: SHEET_TILES + 3,
  deer: SHEET_TILES + 4,
  wolf: SHEET_TILES + 5,
  deerStepA: SHEET_TILES + 6,
  deerStepB: SHEET_TILES + 7,
  wolfStepA: SHEET_TILES + 8,
  wolfStepB: SHEET_TILES + 9,
}

/** Each composed tile as the pack tile under it and the code grid over it. */
export const RECIPES = {
  water: { base: null, over: 'water' },
  rock: { base: PACK.grass, over: 'rock' },
  pine: { base: PACK.grass, over: PACK.pine },
  berryBush: { base: PACK.bush, over: 'berries' },
  deer: { base: null, over: 'deer' },
  wolf: { base: null, over: 'wolf' },
  deerStepA: { base: null, over: 'deerStepA' },
  deerStepB: { base: null, over: 'deerStepB' },
  wolfStepA: { base: null, over: 'wolfStepA' },
  wolfStepB: { base: null, over: 'wolfStepB' },
} as const

export const EMPTY_BUSH = PACK.bush

/** A shelter's three columns by three rows: red roof over a wooden front with a door. */
const SHELTER = [
  [52, 53, 54],
  [64, 65, 66],
  [72, 85, 75],
] as const

/**
 * Picks the left/top, middle or right/bottom part, so any shelter size is covered.
 *
 * @param offset - The position along one side of the shelter, from 0.
 * @param size - The side of the shelter in tiles.
 * @returns 0 for the first part, 1 for the middle, 2 for the last.
 */
function part(offset: number, size: number): number {
  if (offset === 0) return 0
  return offset === size - 1 ? 2 : 1
}

/**
 * Picks the tile of the shelter picture that covers one tile of a shelter.
 *
 * @param dx - The column inside the shelter, from 0.
 * @param dy - The row inside the shelter, from 0.
 * @param size - The side of the shelter in tiles.
 * @returns The tile index on the sheet.
 */
export function shelterTile(dx: number, dy: number, size: number): number {
  return SHELTER[part(dy, size)]![part(dx, size)]!
}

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
 * Ground picture of a map tile. Grass varies by position only, so it never flickers. A
 * `structure` tile (solid shelter, D-080) shows grass: the shelter is drawn over it.
 *
 * @param tile - The tile kind.
 * @param x - The tile column.
 * @param y - The tile row.
 * @returns The atlas tile index.
 */
export function terrainTile(tile: Tile, x: number, y: number): number {
  if (tile === 'water') return COMPOSED.water
  if (tile === 'rock') return COMPOSED.rock
  if (tile === 'tree') return COMPOSED.pine
  const roll = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0
  if (roll % 29 === 0) return PACK.grassFlower
  return roll % 7 === 0 ? PACK.grassTuft : PACK.grass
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
