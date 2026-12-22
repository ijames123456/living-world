import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SHELTER_ACCESS_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { compareStrings } from '../../src/shared/utils/compare'
import { barredShelterIds, createShelterAccess } from '../../src/simulation/world/shelterAccess'

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (const ch of text) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193)
  return (h >>> 0).toString(16)
}

/** Every answer `createShelterAccess` gives for every living human and shelter, in id order. */
function accessProbe(world: WorldState): string {
  const access = createShelterAccess(world)
  if (access === null) return 'null'
  const humans = Object.keys(world.humans).sort(compareStrings)
  const shelters = Object.values(world.structures).sort((a, b) => compareStrings(a.id, b.id))
  const rows: unknown[] = []
  for (const shelter of shelters) {
    rows.push([shelter.id, [...access.hostsOf(shelter)].sort(compareStrings)])
    for (const id of humans) {
      rows.push([id, access.mayRest(id, shelter), access.placesFor(id, shelter), access.mayGrant(id, shelter)])
    }
  }
  for (const id of humans) rows.push([id, [...barredShelterIds(world, access, id)].sort(compareStrings)])
  return `${shelters.length}x${humans.length}:${hash(JSON.stringify(rows))}`
}

/** v2.2 New Game config (kin beds reserved, D-085). */
function newGame(seed: number): SimConfig {
  return toSimConfig(normalizeOptions({ seed }))
}

/** v2.2 New Game config with the PR 1 rule: outsiders barred. */
function barredRule(seed: number): SimConfig {
  const sim = newGame(seed)
  sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  return sim
}

/** Runs `sim` and records the world hash and access probe at each checkpoint. */
function run(seed: number, sim: SimConfig, checkpoints: number[]): string[] {
  const world = createWorld({ seed, sim })
  const out: string[] = []
  let done = 0
  for (const at of checkpoints) {
    while (done < at) {
      tick(world)
      done++
    }
    out.push(`${at}:${hash(JSON.stringify(world))}:${accessProbe(world)}`)
  }
  out.push(`dead:${deadBuilderProbe(world)}`)
  return out
}

/**
 * No run reaches a dead builder in a few thousand ticks, so this removes every builder from a
 * copy of the world: the probe then walks the kin-alive scan (`hasLivingKin`) as well.
 */
function deadBuilderProbe(world: WorldState): string {
  const copy = structuredClone(world)
  for (const shelter of Object.values(copy.structures)) {
    if (shelter.builderId !== null) delete copy.humans[shelter.builderId]
  }
  return accessProbe(copy)
}

// Hashes taken on main dd8653e before T-046 R2-1 split createShelterAccess and placeGroves.
// D-089 (letter names) retook them: with number names put back, the old ones still pass.
describe('same seed after T-046 R2-1 (world)', () => {
  it.each([
    [1, '941d6d98', '6bbc3c49'],
    [2, 'f084a57f', '92c0f048'],
    [3, 'ec27a9ca', '30450c2'],
  ])('seed %i gives the same freshly made world (placeGroves)', (seed, newGameHash, defaultHash) => {
    expect(hash(JSON.stringify(createWorld({ seed, sim: newGame(seed) })))).toBe(newGameHash)
    expect(hash(JSON.stringify(createWorld({ seed })))).toBe(defaultHash)
  })

  it.each([
    [1, ['0:d06f24c7:0x6:65b5ea91', '500:9fc862d9:2x6:5e455b94', '1500:62d2421e:2x6:5e455b94', '3000:6a3efbed:5x6:43e70167', 'dead:5x1:4927015f']],
    [2, ['0:60bd607e:0x6:fa2dbb4a', '500:def8a73d:2x6:9488ddff', '1500:7c59bc2c:2x6:9488ddff', '3000:4a027a0f:5x6:a09fd23a', 'dead:5x1:60346eb2']],
  ])('seed %i gives the same barred-rule run and access answers', { timeout: 120_000 }, (seed, expected) => {
    expect(run(seed, barredRule(seed), [0, 500, 1500, 3000])).toEqual(expected)
  })

  it('seed 1 gives the same New Game run and access answers (kin beds reserved)', { timeout: 120_000 }, () => {
    expect(run(1, newGame(1), [0, 500, 1500])).toEqual(['0:941d6d98:0x6:65b5ea91', '500:c67ce588:1x6:d9753ff7', '1500:3d9be796:1x6:d9753ff7', 'dead:1x5:ee179293'])
  })
})
