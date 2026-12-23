/**
 * Byte maps derived from a human's remembered tiles, so searches read one byte per tile instead
 * of a string. Kept beside the array and never serialized. `writeTile` keeps them current.
 */
import type { GridSize } from '../../shared/utils/grid'
import type { Memory } from '../engine/types'

/** The derived maps of one `tiles` array, indexed like it. */
export interface TileIndex {
  /** The map size and wrap setting the maps were built for. */
  readonly size: GridSize
  /** 1 where grass is remembered. */
  readonly grass: Uint8Array
}

type Tiles = Memory['tiles']

const cache = new WeakMap<Tiles, TileIndex>()

/**
 * Builds the maps on the first call, and again if `size` differs from the one they were built for.
 * @param size - The map's size and whether its edges are joined.
 * @param tiles - Remembered tiles of one human.
 * @returns The maps for this array. Do not change them.
 */
export function tileIndex(size: GridSize, tiles: Tiles): TileIndex {
  const cached = cache.get(tiles)
  if (cached && sameSize(cached.size, size)) return cached
  const index: TileIndex = { size: { ...size }, grass: new Uint8Array(tiles.length) }
  for (let at = 0; at < tiles.length; at++) setTile(index, at, tiles[at]!)
  cache.set(tiles, index)
  return index
}

/**
 * Brings the maps of `tiles` up to date after one tile changed. For `writeTile` only.
 * @param tiles - Remembered tiles, already changed.
 * @param at - Map index of the changed tile.
 */
export function updateTileIndex(tiles: Tiles, at: number): void {
  const index = cache.get(tiles)
  if (index) setTile(index, at, tiles[at]!)
}

/**
 * Whether two sizes describe the same map.
 * @param a - One size.
 * @param b - The other size.
 * @returns True if width, height and wrap agree.
 */
function sameSize(a: GridSize, b: GridSize): boolean {
  return a.width === b.width && a.height === b.height && Boolean(a.wrap) === Boolean(b.wrap)
}

/**
 * Writes one tile into the maps.
 * @param index - The maps, changed in place.
 * @param at - Map index of the tile.
 * @param tile - What is remembered there.
 */
function setTile(index: TileIndex, at: number, tile: Tiles[number]): void {
  index.grass[at] = tile === 'grass' ? 1 : 0
}
