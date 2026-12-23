import { nextInt, type RngState } from '../../shared/rng/rng'
import { wrapAxis, type TilePos } from '../../shared/utils/grid'
import type { TileMap } from '../engine/types'

const ATTEMPTS = 500

/** Where `sampleTile` draws from: a square of half-width `range` around `centre`. */
interface SampleArea {
  centre: TilePos
  range: number
}

/**
 * Picks a random tile at least `edge` tiles from the border, inside `area` if
 * given. Returns the first candidate with a non-negative score, otherwise the
 * best one seen. A joined map (D-075) has no border: `edge` is ignored and `area` may run
 * across the seam.
 *
 * @param rng Random stream, advanced by two draws per candidate, up to `ATTEMPTS` candidates.
 * @param map The map sampled, not changed.
 * @param edge Tiles to keep from the border of a map with hard edges.
 * @param score Rates a candidate; zero or more accepts it.
 * @param area Square to sample in; the whole map when absent.
 * @returns The chosen tile.
 */
export function sampleTile(
  rng: RngState,
  map: TileMap,
  edge: number,
  score: (pos: TilePos) => number,
  area?: SampleArea,
): TilePos {
  if (map.wrap) return sampleWrapped(rng, map, score, area)
  /**
   * Lowest coordinate to draw on one axis.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @returns The lower bound, at least `edge`.
   */
  const low = (c: number) => Math.max(edge, area ? c - area.range : edge)
  /**
   * Highest coordinate to draw on one axis.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @param size Tiles along that axis.
   * @returns The upper bound, at most `size - 1 - edge`.
   */
  const high = (c: number, size: number) =>
    Math.min(size - 1 - edge, area ? c + area.range : size - 1 - edge)
  const x0 = low(area?.centre.x ?? 0)
  const x1 = high(area?.centre.x ?? 0, map.width)
  const y0 = low(area?.centre.y ?? 0)
  const y1 = high(area?.centre.y ?? 0, map.height)
  let best: TilePos = { x: x0, y: y0 }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = { x: nextInt(rng, x0, x1), y: nextInt(rng, y0, y1) }
    const value = score(pos)
    if (value >= 0) return pos
    if (value > bestScore) {
      best = pos
      bestScore = value
    }
  }
  return best
}

/**
 * `sampleTile` on a joined map: the same draws, folded back onto the map.
 *
 * @param rng Random stream, advanced by two draws per candidate, up to `ATTEMPTS` candidates.
 * @param map A map whose edges join, not changed.
 * @param score Rates a candidate; zero or more accepts it.
 * @param area Square to sample in; the whole map when absent.
 * @returns The first accepted tile, else the best one seen.
 */
function sampleWrapped(rng: RngState, map: TileMap, score: (pos: TilePos) => number, area?: SampleArea): TilePos {
  /**
   * The raw range to draw on one axis; it may run past the map edges.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @param size Tiles along that axis.
   * @returns The lowest and highest coordinate.
   */
  const span = (c: number, size: number) =>
    area ? { low: c - area.range, high: c + area.range } : { low: 0, high: size - 1 }
  const xs = span(area?.centre.x ?? 0, map.width)
  const ys = span(area?.centre.y ?? 0, map.height)
  /**
   * Draws one candidate, taking two values from `rng`.
   * @returns The candidate, folded onto the map.
   */
  const draw = (): TilePos => ({
    x: wrapAxis(nextInt(rng, xs.low, xs.high), map.width),
    y: wrapAxis(nextInt(rng, ys.low, ys.high), map.height),
  })
  let best: TilePos = { x: wrapAxis(xs.low, map.width), y: wrapAxis(ys.low, map.height) }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = draw()
    const value = score(pos)
    if (value >= 0) return pos
    if (value > bestScore) {
      best = pos
      bestScore = value
    }
  }
  return best
}
