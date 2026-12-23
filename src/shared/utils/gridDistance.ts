import type { GridSize, TilePos } from './gridTypes'

/**
 * `value` folded into 0..length-1.
 * @param value Coordinate, possibly negative or past the end.
 * @param length Number of tiles along the axis.
 * @returns The folded coordinate.
 */
export function wrapAxis(value: number, length: number): number {
  return ((value % length) + length) % length
}

/**
 * Signed offset from `from` to `to` along an axis of `length` tiles: the plain difference on
 * a map with hard edges, the shorter way round when the edges join (half way: forward).
 * @param from Start coordinate on the axis.
 * @param to End coordinate on the axis.
 * @param length Number of tiles along the axis.
 * @param wrap Whether the two ends of the axis join.
 * @returns The signed number of tiles from `from` to `to`.
 */
export function axisDelta(from: number, to: number, length: number, wrap = false): number {
  const d = to - from
  if (!wrap) return d
  const folded = wrapAxis(d, length)
  return folded > length / 2 ? folded - length : folded
}

/**
 * `Math.abs(axisDelta(...))`, cheaper: distances are measured in scans over a whole map.
 * @param from Start coordinate on the axis.
 * @param to End coordinate on the axis.
 * @param length Number of tiles along the axis.
 * @param wrap Whether the two ends of the axis join.
 * @returns The unsigned number of tiles between the two.
 */
export function axisDistance(from: number, to: number, length: number, wrap = false): number {
  let d = Math.abs(to - from)
  if (!wrap) return d
  if (d >= length) d %= length
  return d > length / 2 ? length - d : d
}

/**
 * The offset from `a` to `b`, the shorter way round when the edges join.
 * @param size Map dimensions and whether its edges join.
 * @param a Position the offset starts at.
 * @param b Position the offset ends at.
 * @returns Signed column and row offsets.
 */
export function delta(size: GridSize, a: TilePos, b: TilePos): { dx: number; dy: number } {
  return {
    dx: axisDelta(a.x, b.x, size.width, size.wrap),
    dy: axisDelta(a.y, b.y, size.height, size.wrap),
  }
}

/**
 * Chebyshev distance: the number of king moves between two tiles.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The number of king moves.
 */
export function distance(size: GridSize, a: TilePos, b: TilePos): number {
  return distanceTo(size, a, b.x, b.y)
}

/**
 * `distance` from `a` to the tile (`x`, `y`) without making a position, for scans over a whole map.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param x Column of the second tile.
 * @param y Row of the second tile.
 * @returns The number of king moves.
 */
export function distanceTo(size: GridSize, a: TilePos, x: number, y: number): number {
  return Math.max(axisDistance(a.x, x, size.width, size.wrap), axisDistance(a.y, y, size.height, size.wrap))
}

/**
 * Orthogonal steps between two tiles.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The column distance plus the row distance.
 */
export function manhattan(size: GridSize, a: TilePos, b: TilePos): number {
  return axisDistance(a.x, b.x, size.width, size.wrap) + axisDistance(a.y, b.y, size.height, size.wrap)
}

/**
 * Squared straight-line distance, for circles such as vision.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The squared straight-line distance.
 */
export function distanceSquared(size: GridSize, a: TilePos, b: TilePos): number {
  const dx = axisDistance(a.x, b.x, size.width, size.wrap)
  const dy = axisDistance(a.y, b.y, size.height, size.wrap)
  return dx * dx + dy * dy
}
