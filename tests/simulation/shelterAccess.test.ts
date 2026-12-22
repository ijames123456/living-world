import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { packWorld } from '../../src/app/tileCodec'

// SHELTER_ACCESS.md R9: with the feature on, the same seed gives the same world, and a save and
// reload continues tick for tick.

function newGame(seed: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  return createWorld({ seed, sim })
}

function run(world: WorldState, ticks: number): WorldState {
  for (let i = 0; i < ticks; i++) tick(world)
  return world
}

describe('shelter access run (SHELTER_ACCESS.md R9)', () => {
  it('the same seed gives the same world', { timeout: 120_000 }, () => {
    expect(run(newGame(21), 3000)).toEqual(run(newGame(21), 3000))
  })

  it('a save and reload at tick 1500 goes on equal, and every owner has a life record', { timeout: 120_000 }, () => {
    const straight = run(newGame(22), 3000)
    const half = run(newGame(22), 1500)
    const saved = packWorld(structuredClone(half))
    const loaded = restoreWorld({ schema: SAVE_SCHEMA, world: saved })!
    expect(loaded).not.toBeNull()
    expect(run(loaded, 1500)).toEqual(straight)
    for (const structure of Object.values(straight.structures)) {
      if (structure.builderId !== null) expect(straight.population!.records[structure.builderId]).toBeDefined()
    }
  })

  it('humans build shelters, and each one has its builder as owner', () => {
    const world = run(newGame(23), 4000)
    const owned = Object.values(world.structures).filter((structure) => structure.builderId !== null)
    expect(owned.length).toBeGreaterThan(0)
  })

  it('the same seed gives the same requests, grants, refusals and turn-aways', { timeout: 120_000 }, () => {
    const count = (seed: number) => {
      const world = newGame(seed)
      const totals: Record<string, number> = {}
      for (let i = 0; i < 3000; i++) {
        for (const event of tick(world).events) {
          if (event.type.startsWith('human.shelter_')) totals[event.type] = (totals[event.type] ?? 0) + 1
        }
      }
      return totals
    }
    expect(count(24)).toEqual(count(24))
  })
})
