function lattice(seed: number, x: number, y: number): number {
  let h = seed ^ Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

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
