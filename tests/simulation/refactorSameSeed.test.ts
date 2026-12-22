import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

/**
 * The v2.2 New Game world with shelter owners on: the one run that reads `decisionInput`
 * (barred shelters, hosts) and `kin.ts`, which `golden.test.ts` leaves switched off. Hashes were
 * taken on main before the SonarQube cleanup (chore/sonar-cleanup), so they prove it changed no run.
 * D-092 (letter names) retook the hashes: with number names put back, the old ones still pass.
 */
function accessRunHash(seed: number, ticks: number): string {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  const world = createWorld({ seed, sim })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world))
}

describe('same seed after the SonarQube cleanup', () => {
  it.each([
    [1, '6a3efbed'],
    [2, '4a027a0f'],
  ])('seed %i gives the same shelter-access world after 3000 ticks', { timeout: 180_000 }, (seed, expected) => {
    expect(accessRunHash(seed, 3000)).toBe(expected)
  })
})
