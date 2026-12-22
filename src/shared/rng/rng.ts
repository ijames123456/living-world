/** sfc32. The state is a plain array so it serializes with the world (D-015). */
export type RngState = [number, number, number, number]

/**
 * Creates a splitmix32 generator, used to expand one seed into well mixed 32-bit words.
 * @param seed Starting value, read as an unsigned 32-bit integer.
 * @returns A function that gives the next unsigned 32-bit integer on each call.
 */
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

/**
 * Creates the RNG state for a seed; the same seed gives the same state.
 * @param seed Seed of the random stream.
 * @returns A new four-word state.
 */
export function createRng(seed: number): RngState {
  const next = splitmix32(seed)
  return [next(), next(), next(), next()]
}

/**
 * Returns a float in [0, 1) and advances the state.
 * @param state RNG state, advanced in place.
 * @returns The next float in the stream.
 */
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

/**
 * Returns an integer in [min, max], both inclusive.
 * Takes exactly one draw from the stream.
 * @param state RNG state, advanced in place.
 * @param min Lowest integer that can be returned.
 * @param max Highest integer that can be returned, not below `min`.
 * @returns A random integer in the range.
 */
export function nextInt(state: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(state) * (max - min + 1))
}

/**
 * A separate seed per label, so one generator does not reshuffle another.
 * @param seed Base seed.
 * @param label Name of the stream that needs its own seed.
 * @returns An unsigned 32-bit seed, always the same for the same seed and label.
 */
export function deriveSeed(seed: number, label: string): number {
  let hash = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < label.length; i++) {
    hash = Math.imul(hash ^ label.codePointAt(i)!, 0x01000193) >>> 0
  }
  return splitmix32(hash)()
}
