/** sfc32. The state is a plain array so it serializes with the world (D-015). */
export type RngState = [number, number, number, number]

function splitmix32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x9e3779b9) >>> 0
    let t = a ^ (a >>> 16)
    t = Math.imul(t, 0x21f0aaad)
    t ^= t >>> 15
    t = Math.imul(t, 0x735a2d97)
    return (t ^ (t >>> 15)) >>> 0
  }
}

export function createRng(seed: number): RngState {
  const next = splitmix32(seed)
  return [next(), next(), next(), next()]
}

/** Returns a float in [0, 1) and advances the state. */
export function nextFloat(state: RngState): number {
  const [a, b, c, d] = state
  // `| 0` wraps to int32; Math.trunc does not, and the random stream must stay identical.
  const t = (((a + b) | 0) + d) | 0 // NOSONAR S7767
  state[0] = (b ^ (b >>> 9)) >>> 0
  state[1] = (c + (c << 3)) >>> 0
  state[2] = (((c << 21) | (c >>> 11)) + t) >>> 0
  state[3] = (d + 1) >>> 0
  return (t >>> 0) / 4294967296
}

/** Returns an integer in [min, max], both inclusive. */
export function nextInt(state: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(state) * (max - min + 1))
}

/** A separate seed per label, so one generator does not reshuffle another. */
export function deriveSeed(seed: number, label: string): number {
  let hash = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < label.length; i++) {
    hash = Math.imul(hash ^ label.codePointAt(i)!, 0x01000193) >>> 0
  }
  return splitmix32(hash)()
}
