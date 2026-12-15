import { describe, expect, it } from 'vitest'
import { createRng, nextFloat } from '../../src/shared/rng/rng'
import { findPath, stepsFrom, toIndex, type TilePos } from '../../src/shared/utils/grid'
import { findRoute, searchFrom } from '../../src/simulation/ai/search'

/** A random grid of open and blocked tiles. */
function randomGrid(seed: number, width: number, height: number): boolean[] {
  const rng = createRng(seed)
  return Array.from({ length: width * height }, () => nextFloat(rng) < 0.7)
}

// The AI search must move exactly like `findPath` and `stepsFrom` in grid.ts. If
// grid.ts changes its moves (8 directions, D-042), set DIAGONAL in ai/search.ts to match.
describe('ai search', () => {
  it('finds the same steps and paths as grid.ts', () => {
    for (let seed = 0; seed < 20; seed++) {
      const size = { width: 30, height: 20 }
      const open = randomGrid(seed, size.width, size.height)
      const start = { x: 15, y: 10 }
      open[toIndex(size, start)] = true
      const passable = (pos: TilePos) => open[toIndex(size, pos)]!

      const search = searchFrom(size, start, (index) => open[index]!)
      expect([...search.steps], `seed ${seed}`).toEqual(stepsFrom(size, start, passable))

      for (const goal of [{ x: 0, y: 0 }, { x: 29, y: 19 }, { x: 3, y: 17 }]) {
        const isGoal = (pos: TilePos) => pos.x === goal.x && pos.y === goal.y
        const expected = findPath(size, start, isGoal, passable)
        const actual = findRoute(size, start, (index) => index === toIndex(size, goal), (index) =>
          open[index]!,
        )
        expect(actual, `seed ${seed} to ${goal.x},${goal.y}`).toEqual(expected)
      }
    }
  })
})
