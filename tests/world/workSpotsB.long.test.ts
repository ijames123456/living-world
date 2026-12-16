import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'
import { expectOnePerTile, world } from './workSpotsHelpers'

describe('a long run with one human per work tile (seeds 2, 3, crowded)', () => {
  function newGame(seed: number, solidOn: boolean): WorldState {
    const sim = toSimConfig(normalizeOptions({ seed, humanCount: 12 }))
    sim.exclusiveSpots = true
    if (solidOn) sim.solidShelters = true
    return createWorld({ seed, sim })
  }

  /** Runs and checks every tick; returns the events and the longest run of ticks any human spent at 0 hunger or thirst. */
  function run(w: WorldState, ticks: number): { events: SimEvent[]; longestZero: number } {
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

  it.each([
    [2, true],
    [3, false],
  ])('seed %i, solid shelters %s: one per tile, nobody stuck at 0, same seed same result', { timeout: 300_000 }, (seed, solidOn) => {
    const a = newGame(seed, solidOn)
    const { events, longestZero } = run(a, 3000)
    expect(longestZero).toBe(0)
    expect(events.filter((e) => e.type === 'human.drank').length).toBeGreaterThan(50)
    expect(events.filter((e) => e.type === 'human.ate').length).toBeGreaterThan(50)
    expect(events.some((e) => e.type === 'human.conversed')).toBe(true)
    const b = newGame(seed, solidOn)
    for (let i = 0; i < 3000; i++) tick(b)
    expect(b).toEqual(a)
  })

  it('a crowded run with solid shelters and a starting shelter keeps one per tile', { timeout: 300_000 }, () => {
    const w = world((sim) => {
      sim.solidShelters = true
      sim.humanCount = 30
    }, 9)
    const { events } = run(w, 1000)
    expect(events.some((e) => e.type === 'human.rested' && e.data.sheltered)).toBe(true)
  })
})
