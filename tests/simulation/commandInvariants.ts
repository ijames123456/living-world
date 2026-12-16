import { describe, expect, it } from 'vitest'
import { toIndex } from '../../src/shared/utils/grid'
import type { WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'
import { baseRegion } from '../../src/simulation/world/base'
import { CONFIGS, liveRun } from './commandScript'

/** What is broken in the world now; empty when nothing is. */
function broken(world: WorldState): string[] {
  const problems: string[] = []
  const region = baseRegion(world)
  for (const { id, needs, personality, position, activity, memory } of listHumans(world)) {
    if (Object.values(needs).some((value) => !(value >= 0 && value <= 100))) problems.push(`${id} needs`)
    if (Object.values(personality).some((value) => !(value >= 0 && value <= 1))) problems.push(`${id} traits`)
    const index = toIndex(world.map, position)
    if (world.map.tiles[index] !== 'grass' || !region[index]) problems.push(`${id} position`)
    // `gather_wood` aims at a tile, not at a resource (D-073), so only `gather` has a target id.
    if (activity.kind !== 'gather') continue
    const target = activity.targetId!
    if (!world.resources[target] || !memory.places[target]) problems.push(`${id} gather target`)
  }
  if (Object.keys(world.structures).length > world.config.maxShelters) problems.push('too many shelters')
  return problems
}

/** Random Creator commands over `seeds`, default and New Game, break no invariant (V2.1, D-078). */
export function fuzzCommands(seeds: number[]): void {
  describe.each(CONFIGS)('random commands in a %s world', (_name, sim) => {
    it.each(seeds)('keeps the invariants for seed %i', (seed) => {
      const failures: string[] = []
      liveRun(seed, sim, {
        ticks: 2000,
        every: 50,
        onTick: (world) => {
          if (failures.length === 0) failures.push(...broken(world).map((p) => `tick ${world.tick}: ${p}`))
        },
      })
      expect(failures).toEqual([])
    })
  })
}
