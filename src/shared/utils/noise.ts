/**
 * A pseudo-random value fixed by the seed and one lattice point.
 * @param seed Noise seed.
 * @param x Lattice column.
 * @param y Lattice row.
 * @returns A value in [0, 1).
 */
function lattice(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * Smoothstep easing, so the noise has no visible creases at cell edges.
 * @param t Position within a cell, 0 to 1.
 * @returns The eased position, 0 to 1.
 */
const smooth = (t: number) => t * t * (3 - 2 * t)
/**
 * Linear interpolation between two values.
 * @param a Value at `t` = 0.
 * @param b Value at `t` = 1.
 * @param t Blend factor.
 * @returns The blended value.
 */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Value noise that repeats every `size` tiles in both directions, for a map whose edges join
 * (D-075): the lattice has `cells` cells across, so a feature is `size / cells` tiles wide, and
 * the last cell blends back into the first. `size` and `cells` are positive integers.
 * @param seed Noise seed.
 * @param x Tile column.
 * @param y Tile row.
 * @param size Tiles after which the noise repeats on both axes.
 * @param cells Lattice cells across `size`.
 * @returns A value in [0, 1).
 */
export function periodicNoise(seed: number, x: number, y: number, size: number, cells: number): number {
  // Integer products before the one division keep cell edges exact.
  const fx = (x * cells) / size
  const fy = (y * cells) / size
  const gx = Math.floor(fx)
  const gy = Math.floor(fy)
  const tx = smooth(fx - gx)
  const ty = smooth(fy - gy)
  const cx = ((gx % cells) + cells) % cells
  const cy = ((gy % cells) + cells) % cells
  const nx = (cx + 1) % cells
  const ny = (cy + 1) % cells
  return lerp(
    lerp(lattice(seed, cx, cy), lattice(seed, nx, cy), tx),
    lerp(lattice(seed, cx, ny), lattice(seed, nx, ny), tx),
    ty,
  )
}

/**
 * Lattice cells across a joined map of `size` tiles for features about `scale` tiles wide.
 * @param size Tiles across the joined map.
 * @param scale Wanted feature size in tiles.
 * @returns A whole number of cells, at least 1.
 */
export function periodicCells(size: number, scale: number): number {
  return Math.max(1, Math.round(size / scale))
}

/**
 * 2D value noise in [0, 1). `scale` is the feature size in tiles.
 * @param seed Noise seed.
 * @param x Tile column.
 * @param y Tile row.
 * @param scale Feature size in tiles.
 * @returns The noise value at that tile.
 */
export function valueNoise(seed: number, x: number, y: number, scale: number): number {
  const gx = Math.floor(x / scale)
  const gy = Math.floor(y / scale)
  const tx = smooth(x / scale - gx)
  const ty = smooth(y / scale - gy)
  return lerp(
    lerp(lattice(seed, gx, gy), lattice(seed, gx + 1, gy), tx),
    lerp(lattice(seed, gx, gy + 1), lattice(seed, gx + 1, gy + 1), tx),
    ty,
  )
}
