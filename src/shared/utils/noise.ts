function lattice(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Value noise that repeats every `size` tiles in both directions, for a map whose edges join
 * (D-074): the lattice has `cells` cells across, so a feature is `size / cells` tiles wide, and
 * the last cell blends back into the first. `size` and `cells` are positive integers.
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

/** Lattice cells across a joined map of `size` tiles for features about `scale` tiles wide. */
export function periodicCells(size: number, scale: number): number {
  return Math.max(1, Math.round(size / scale))
}

/** 2D value noise in [0, 1). `scale` is the feature size in tiles. */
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
