import type { Tile, WorldState } from '../simulation/engine/types'

/**
 * Save-only form of `Memory.tiles` (schema 16): runs of one tile as `<length><code>`, the length
 * left out when it is 1. The running world keeps its array; a save of 65 536 entries per human
 * would otherwise be most of the file.
 */
const CODES: Record<Tile, string> = { grass: 'g', tree: 't', rock: 'r', water: 'w', structure: 's', bush: 'b' }
const UNSEEN = '.'
const TILES = new Map<string, Tile | null>([
  [UNSEEN, null],
  ...Object.entries(CODES).map(([tile, code]): [string, Tile] => [code, tile as Tile]),
])

/**
 * Packs a tile array as run-length text, one code per tile and a count before a run.
 *
 * @param tiles - The tiles in map order; null is an unseen tile.
 * @returns The packed text that `decodeTiles` reads back.
 */
export function encodeTiles(tiles: readonly (Tile | null)[]): string {
  const runs: string[] = []
  let start = 0
  for (let i = 1; i <= tiles.length; i++) {
    if (i < tiles.length && tiles[i] === tiles[start]) continue
    const tile = tiles[start]
    const length = i - start
    runs.push(`${length > 1 ? length : ''}${tile ? CODES[tile] : UNSEEN}`)
    start = i
  }
  return runs.join('')
}

/**
 * Throws unless `text` is well formed and describes exactly `count` tiles.
 *
 * @param text - The run-length text written by `encodeTiles`.
 * @param count - The number of tiles expected.
 * @returns The tiles in map order; null is an unseen tile.
 * @throws When a run is malformed or the text does not describe exactly `count` tiles.
 */
export function decodeTiles(text: string, count: number): (Tile | null)[] {
  const tiles = new Array<Tile | null>(count)
  // Sticky: each run must start where the last one ended. `exec` moves `lastIndex` on a match.
  const runs = /(\d*)(\D)/y
  let filled = 0
  let read = 0
  for (let match = runs.exec(text); match !== null; match = runs.exec(text)) {
    const [run, digits, code] = match
    const tile = TILES.get(code!)
    const length = digits ? Number(digits) : 1
    if (tile === undefined || length < 1 || filled + length > count) throw new Error('Bad tile run')
    tiles.fill(tile, filled, filled + length)
    filled += length
    read += run.length
  }
  if (read !== text.length || filled !== count) throw new Error('Bad tile data')
  return tiles
}

/**
 * The world as it is written to a save. The live world is not touched.
 *
 * @param world - The running world.
 * @returns A copy whose remembered tiles are packed as text.
 */
export function packWorld(world: WorldState): unknown {
  const humans = Object.entries(world.humans).map(([id, human]) => [
    id,
    { ...human, memory: { ...human.memory, tiles: encodeTiles(human.memory.tiles) } },
  ])
  return { ...world, humans: Object.fromEntries(humans) }
}

/**
 * Puts the tile arrays of a packed world back, in place. Older saves hold arrays already.
 *
 * @param world - The loaded world; changed in place.
 */
export function unpackWorld(world: WorldState): void {
  const count = world.config.mapSize ** 2
  for (const human of Object.values(world.humans)) {
    const memory = human?.memory as { tiles?: unknown } | undefined
    if (typeof memory?.tiles === 'string') memory.tiles = decodeTiles(memory.tiles, count)
  }
}
