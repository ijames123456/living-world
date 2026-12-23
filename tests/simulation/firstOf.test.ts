import { describe, expect, it } from 'vitest'
import { createRng, nextInt } from '../../src/shared/rng/rng'
import { firstOf } from '../../src/simulation/ai/routes'
import { createSearchBuffers, firstGoal, searchMatching } from '../../src/simulation/ai/search'

describe('firstOf', () => {
  it('picks the goal a scan of the search would meet first', () => {
    const size = { width: 12, height: 10, wrap: true }
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRng(seed)
      const tiles = Array.from({ length: 120 }, () => (nextInt(rng, 0, 4) > 0 ? 'grass' : 'water'))
      const start = { x: nextInt(rng, 0, 11), y: nextInt(rng, 0, 9) }
      const search = searchMatching(size, start, tiles, 'grass', createSearchBuffers())
      const goals = Array.from({ length: nextInt(rng, 0, 8) }, () => nextInt(rng, 0, 119))
      expect(firstOf(search, goals)).toBe(firstGoal(search, (index) => goals.includes(index)))
    }
  })
})
