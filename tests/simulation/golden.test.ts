import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

/**
 * Keys added by V2 knowledge transfer are left out, so the hash proves that adding them
 * changed nothing else while the feature is off (V2 design, section 13).
 */
const V2_KEYS = new Set(['heard', 'knowledge'])

function runHash(seed: number, ticks: number): string {
  const world = createWorld({ seed })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world, (key, value: unknown) => (V2_KEYS.has(key) ? undefined : value)))
}

describe('golden run', () => {
  it.each([
    [1, 'cf1abb5f'],
    [2, 'c4d8f059'],
  ])('seed %i gives the same world after 1500 ticks as before V2', (seed, expected) => {
    expect(runHash(seed, 1500)).toBe(expected)
  })
})
