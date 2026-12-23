import { describe, expect, it } from 'vitest'
import { createRng, nextInt } from '../../src/shared/rng/rng'
import type { GridSize } from '../../src/shared/utils/grid'
import { createSearchBuffers, searchGrass, searchMatching } from '../../src/simulation/ai/search'
import type { Memory } from '../../src/simulation/engine/types'
import { tileIndex } from '../../src/simulation/memory/tileIndex'
import { writeTile } from '../../src/simulation/memory/tileStats'

const VALUES: Memory['tiles'] = ['grass', 'grass', 'grass', 'water', 'tree', 'structure', null]

function randomTiles(seed: number, count: number): Memory['tiles'] {
  const rng = createRng(seed)
  return Array.from({ length: count }, () => VALUES[nextInt(rng, 0, VALUES.length - 1)]!)
}

function scribble(seed: number, tiles: Memory['tiles'], writes: number): void {
  const rng = createRng(seed)
  for (let i = 0; i < writes; i++) {
    writeTile(tiles, nextInt(rng, 0, tiles.length - 1), VALUES[nextInt(rng, 0, VALUES.length - 1)]!)
  }
}

describe('tileIndex', () => {
  it.each([true, false])('matches a fresh build after many writes (wrap %s)', (wrap) => {
    const size: GridSize = { width: 9, height: 7, wrap }
    const tiles = randomTiles(1, 63)
    tileIndex(size, tiles)
    scribble(2, tiles, 2000)
    expect(tileIndex(size, tiles)).toEqual(tileIndex(size, [...tiles]))
  })

  it('is rebuilt for another size or wrap', () => {
    const tiles = randomTiles(3, 64)
    const first = tileIndex({ width: 8, height: 8, wrap: true }, tiles)
    expect(tileIndex({ width: 8, height: 8, wrap: true }, tiles)).toBe(first)
    expect(tileIndex({ width: 8, height: 8 }, tiles)).not.toBe(first)
  })
})

describe('searchGrass', () => {
  it.each([true, false])('gives the same search as searchMatching (wrap %s)', (wrap) => {
    const size: GridSize = { width: 12, height: 10, wrap }
    for (let seed = 1; seed <= 40; seed++) {
      const tiles = randomTiles(seed, 120)
      const rng = createRng(seed + 100)
      // Any tile may be the start, grass or not.
      const start = { x: nextInt(rng, 0, 11), y: nextInt(rng, 0, 9) }
      const want = searchMatching(size, start, tiles, 'grass', createSearchBuffers())
      const got = searchGrass(size, start, tileIndex(size, tiles).grass, createSearchBuffers())
      expect(got.reached).toBe(want.reached)
      expect(got.steps).toEqual(want.steps)
      expect([...got.order.slice(0, got.reached)]).toEqual([...want.order.slice(0, want.reached)])
      for (const at of got.order.slice(1, got.reached)) expect(got.parent[at]).toBe(want.parent[at])
    }
  })
})
