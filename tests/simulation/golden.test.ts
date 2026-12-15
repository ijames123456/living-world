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
 * changed nothing else while the feature is off (V2 design, section 13). The hashes were
 * retaken when D-054 (variable conversation length) changed conversations; before D-054
 * they were cf1abb5f and c4d8f059.
 * T-029 (D-055) changed spawn names and
 * positions, so they were retaken again (before: eca00626 and 5001fe78).
 */
const V2_KEYS = new Set(['heard', 'knowledge'])

function runHash(seed: number, ticks: number): string {
  const world = createWorld({ seed })
  // The feature is on by default since T5; off, V1 behaviour must come back exactly.
  world.config.social.knowledge.enabled = false
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world, (key, value: unknown) => (V2_KEYS.has(key) ? undefined : value)))
}

describe('golden run', () => {
  it.each([
    [1, '3965484'],
    [2, '8ee164e3'],
  ])('seed %i gives the same world after 1500 ticks as before V2 (after D-054)', (seed, expected) => {
    expect(runHash(seed, 1500)).toBe(expected)
  })
})
