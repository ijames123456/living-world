import { describe, expect, it } from 'vitest'
import { createRng, nextFloat } from '../../src/shared/rng/rng'
import { findPath, moveTargets, type GridSize, type TilePos } from '../../src/shared/utils/grid'

/** FNV-1a, enough to notice any change in the answers. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (const ch of text) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193)
  return (h >>> 0).toString(16)
}

/** Every `moveTargets` answer many paths and every `isPassable` call in order, on a seeded map with 30% blocked tiles. */
function probe(seed: number, wrap: boolean): string {
  const size: GridSize = { width: 23, height: 17, wrap }
  const rng = createRng(seed)
  const blocked = Array.from({ length: size.width * size.height }, () => nextFloat(rng) < 0.3)
  const calls: number[] = []
  const open = ({ x, y }: TilePos): boolean => {
    calls.push(y * size.width + x)
    return blocked[y * size.width + x] === false
  }
  const rows: unknown[] = []
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      rows.push(moveTargets(size, { x, y }, open, true), moveTargets(size, { x, y }, open, false))
      const goal = { x: (x * 7) % size.width, y: (y * 5) % size.height }
      rows.push(findPath(size, { x, y }, (t) => t.x === goal.x && t.y === goal.y, open))
    }
  }
  return hash(JSON.stringify([rows, calls]))
}

// Hashes taken on main da8b2f8 before T-046 R3-6 moved the closures out of moveTargets.
describe('same answers after T-046 R3-6 (grid)', () => {
  it.each([
    [1, false, '245ef53e'],
    [1, true, '485ac8d3'],
    [2, false, 'a6c7c549'],
    [2, true, '7f22af9a'],
  ])('seed %i, wrap %s', (seed, wrap, expected) => {
    expect(probe(seed, wrap)).toBe(expected)
  })
})
