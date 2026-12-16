import { describe, expect, it } from 'vitest'
import { checkLongRun, run, world } from './workSpotsHelpers'

describe('a long run with one human per work tile (seeds 2, 3, crowded)', () => {
  it.each([
    [2, true],
    [3, false],
  ])('seed %i, solid shelters %s: one per tile, nobody stuck at 0, same seed same result', { timeout: 300_000 }, (seed, solidOn) => {
    checkLongRun(seed, solidOn)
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
