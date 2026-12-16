import { describe, expect, it } from 'vitest'
import { createSearchBuffers, searchFrom, searchMatching } from '../../src/simulation/ai/search'
import { createRng, nextFloat } from '../../src/shared/rng/rng'
import { besideValue, neighbors4, toPos } from '../../src/shared/utils/grid'

/** The inlined loops must answer exactly as the plain ones do. */
describe.each([false, true])('fast grid paths (wrap %s)', (wrap) => {
  const size = { width: 9, height: 7, wrap }
  const maps = Array.from({ length: 50 }, (_, seed) => {
    const rng = createRng(seed)
    return Array.from({ length: size.width * size.height }, () => nextFloat(rng) < 0.7)
  })

  it('searchMatching equals searchFrom from every start', () => {
    for (const open of maps) {
      for (let start = 0; start < open.length; start++) {
        const from = toPos(size, start)
        const fast = searchMatching(size, from, open, true, createSearchBuffers())
        const plain = searchFrom(size, from, (i) => open[i]!, undefined, createSearchBuffers())
        expect(fast.steps).toEqual(plain.steps)
        expect(fast.reached).toBe(plain.reached)
        expect(fast.order.slice(0, fast.reached)).toEqual(plain.order.slice(0, plain.reached))
        for (const i of fast.order.slice(0, fast.reached)) expect(fast.parent[i]).toBe(plain.parent[i])
      }
    }
  })

  it('besideValue equals a look at the four neighbours', () => {
    for (const cells of maps) {
      for (let i = 0; i < cells.length; i++) {
        const expected = neighbors4(size, toPos(size, i)).some((p) => !cells[p.y * size.width + p.x])
        expect(besideValue(size, cells, i, false)).toBe(expected)
      }
    }
  })
})
