import { describe, it } from 'vitest'
import { checkLongRun } from './workSpotsHelpers'

describe('a long run with one human per work tile (seeds 1, 4)', () => {
  it.each([
    [1, false],
    [4, true],
  ])('seed %i, solid shelters %s: one per tile, nobody stuck at 0, same seed same result', { timeout: 300_000 }, (seed, solidOn) => {
    checkLongRun(seed, solidOn)
  })
})
