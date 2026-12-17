/** Shared by the workSpots test files (D-080). Test code only. */
import { expect } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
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
function expectOnePerTile(w: WorldState): void {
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

function newGame(seed: number, solidOn: boolean): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount: 12 }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  sim.exclusiveSpots = true
  if (solidOn) sim.solidShelters = true
  return createWorld({ seed, sim })
}

/** Runs and checks every tick; returns the events and the longest run of ticks any human spent at 0 hunger or thirst. */
export function run(w: WorldState, ticks: number): { events: SimEvent[]; longestZero: number } {
  const events: SimEvent[] = []
  const zero = new Map<string, number>()
  let longestZero = 0
  for (let i = 0; i < ticks; i++) {
    events.push(...tick(w).events)
    expectOnePerTile(w)
    for (const human of listHumans(w)) {
      const atZero = human.needs.hunger === 0 || human.needs.thirst === 0
      const count = atZero ? (zero.get(human.id) ?? 0) + 1 : 0
      zero.set(human.id, count)
      longestZero = Math.max(longestZero, count)
    }
  }
  return { events, longestZero }
}

/** One seed of the long run: one per tile, nobody stuck at 0, same seed same result. */
export function checkLongRun(seed: number, solidOn: boolean): void {
  const a = newGame(seed, solidOn)
  const { events, longestZero } = run(a, 3000)
  expect(longestZero).toBe(0)
  expect(events.filter((e) => e.type === 'human.drank').length).toBeGreaterThan(50)
  expect(events.filter((e) => e.type === 'human.ate').length).toBeGreaterThan(50)
  expect(events.some((e) => e.type === 'human.conversed')).toBe(true)
  const b = newGame(seed, solidOn)
  for (let i = 0; i < 3000; i++) tick(b)
  expect(b).toEqual(a)
}
