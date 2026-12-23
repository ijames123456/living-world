/**
 * Byte maps derived from a human's remembered tiles, so searches read one byte per tile instead
 * of a string. Kept beside the array and never serialized. `writeTile` keeps them current.
 */
import { besideValue, sideIndex, type GridSize } from '../../shared/utils/grid'
import type { Memory } from '../engine/types'

/** The derived maps of one `tiles` array, indexed like it. */
export interface TileIndex {
  /** The map size and wrap setting the maps were built for. */
  readonly size: GridSize
  /** 1 where grass is remembered. */
  readonly grass: Uint8Array
  /** 1 where the tile was never seen. */
  readonly unseen: Uint8Array
  /** 1 on a frontier: grass beside a never-seen tile. Padded to a multiple of 4. */
  readonly frontier: Uint8Array
  /** `frontier` four tiles at a time, to skip stretches without one. */
  readonly words: Int32Array
  /** 1 where water is remembered. */
  readonly water: Uint8Array
  /** 1 beside remembered water: a drinking spot if the tile is walkable. */
  readonly nearWater: Uint8Array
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
  const index = emptyIndex(size, tiles.length)
  for (let at = 0; at < tiles.length; at++) setTile(index, at, tiles[at]!)
  for (let at = 0; at < tiles.length; at++) {
    setFrontier(index, at)
    setNearWater(index, at)
  }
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
  if (!index) return
  const wasUnseen = index.unseen[at]
  const wasWater = index.water[at]
  setTile(index, at, tiles[at]!)
  setFrontier(index, at)
  // A neighbour's flags change only when this tile is first seen or its water does.
  if (wasUnseen !== index.unseen[at]) forSides(index, at, setFrontier)
  if (wasWater !== index.water[at]) forSides(index, at, setNearWater)
}

/**
 * Applies `set` to each neighbour of a tile.
 * @param index - The maps, changed in place.
 * @param at - Map index of the tile.
 * @param set - Recomputes one flag of a tile.
 */
function forSides(index: TileIndex, at: number, set: (index: TileIndex, at: number) => void): void {
  const x = at % index.size.width
  for (let side = 0; side < 4; side++) {
    const next = sideIndex(index.size, at, x, side)
    if (next >= 0) set(index, next)
  }
}

/**
 * The first frontier at or after `from`, in map order.
 * @param index - The maps of one tile array.
 * @param from - The map index to look from.
 * @returns The map index, or -1 if there is none.
 */
export function nextFrontier({ frontier, words }: TileIndex, from: number): number {
  let at = from
  while (at < frontier.length) {
    if ((at & 3) === 0 && words[at >> 2] === 0) at += 4
    else if (frontier[at] === 1) return at
    else at++
  }
  return -1
}

/**
 * Maps with every tile still to be filled in.
 * @param size - The map's size.
 * @param count - The number of tiles.
 * @returns The maps, all zero.
 */
function emptyIndex(size: GridSize, count: number): TileIndex {
  const frontier = new Uint8Array(Math.ceil(count / 4) * 4)
  return {
    size: { ...size },
    grass: new Uint8Array(count),
    unseen: new Uint8Array(count),
    frontier,
    words: new Int32Array(frontier.buffer),
    water: new Uint8Array(count),
    nearWater: new Uint8Array(count),
  }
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
  index.unseen[at] = tile === null ? 1 : 0
  index.water[at] = tile === 'water' ? 1 : 0
}

/**
 * Recomputes the near-water flag of one tile from the other maps.
 * @param index - The maps, changed in place.
 * @param at - Map index of the tile.
 */
function setNearWater(index: TileIndex, at: number): void {
  index.nearWater[at] = besideValue(index.size, index.water, at, 1) ? 1 : 0
}

/**
 * Recomputes the frontier flag of one tile from the other maps.
 * @param index - The maps, changed in place.
 * @param at - Map index of the tile.
 */
function setFrontier(index: TileIndex, at: number): void {
  index.frontier[at] = index.grass[at] === 1 && besideValue(index.size, index.unseen, at, 1) ? 1 : 0
}
