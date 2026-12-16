/** Shared by the workSpots test files (D-080). Test code only. */
import { expect } from 'vitest'
import { toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { WorldState } from '../../src/simulation/engine/types'
import { listHumans, listStructures } from '../../src/simulation/selectors'
import { entryOf } from '../../src/simulation/world/shelters'
import { holdsSpot } from '../../src/simulation/world/workSpots'

export function world(change: (sim: SimConfig) => void = () => {}, seed = 1): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.exclusiveSpots = true
  sim.humanCount = 6
  change(sim)
  return createWorld({ seed, sim })
}

/** Throws if two humans that hold a tile stand on the same one, or one holds an entry tile. */
export function expectOnePerTile(w: WorldState): void {
  const held = new Set<number>()
  const entries = new Set(
    w.config.solidShelters ? listStructures(w).map((s) => toIndex(w.map, entryOf(w.map, s)!)) : [],
  )
  for (const human of listHumans(w)) {
    if (!holdsSpot(human)) continue
    const index = toIndex(w.map, human.position)
    expect(held.has(index)).toBe(false)
    expect(entries.has(index)).toBe(false)
    held.add(index)
  }
}
