import { describe, expect, it } from 'vitest'
import { createRng, nextInt, type RngState } from '../../src/shared/rng/rng'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { areaRoute, enterRoute, routeToOneOf } from '../../src/simulation/ai/routes'
import { createSearchBuffers, searchGrass, searchMatching } from '../../src/simulation/ai/search'
import { withSharedSearch } from '../../src/simulation/ai/sharedSearch'
import { tileIndex } from '../../src/simulation/memory/tileIndex'

const SIZE = 11

/** Outside `withSharedSearch` the same call scans as before, so it is the reference. */
function same<T>(input: DecisionInput, plan: () => T): void {
  const scanned = plan()
  expect(withSharedSearch(input, plan)).toEqual(scanned)
}

function pick(rng: RngState): { x: number; y: number } {
  return { x: nextInt(rng, 0, SIZE - 1), y: nextInt(rng, 0, SIZE - 1) }
}

function randomInput(rng: RngState, wrap: boolean, flags: boolean): DecisionInput {
  const tiles = Array.from({ length: SIZE * SIZE }, () => (nextInt(rng, 0, 3) > 0 ? 'grass' : 'water'))
  const places = { a: { kind: 'shelter', pos: pick(rng), size: 2 } }
  return {
    self: { position: pick(rng) },
    memory: { tiles, places },
    percepts: { humans: Array.from({ length: 4 }, () => ({ pos: pick(rng), busy: true })) },
    config: { mapSize: SIZE, wrap, exclusiveSpots: flags, solidShelters: flags },
  } as unknown as DecisionInput
}

describe('routes through the shared search', () => {
  it.each([
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ])('match the scan (wrap %s, exclusive spots and solid shelters %s)', (wrap, flags) => {
    for (let seed = 1; seed <= 150; seed++) {
      const rng = createRng(seed)
      const input = randomInput(rng, wrap, flags)
      const goals = new Map(Array.from({ length: nextInt(rng, 1, 6) }, () => [nextInt(rng, 0, SIZE * SIZE - 1), 0]))
      const area = { pos: pick(rng), size: 3 }
      const avoid = new Set([nextInt(rng, 0, SIZE * SIZE - 1)])
      same(input, () => routeToOneOf(input, goals))
      same(input, () => areaRoute(input, area, avoid))
      same(input, () => enterRoute(input, area))
    }
  })
})

describe('searchGrass on narrow and odd maps', () => {
  it.each([
    [1, 9],
    [9, 1],
    [2, 2],
    [3, 7],
    [13, 5],
  ])('gives the same search as searchMatching (%i x %i)', (width, height) => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = createRng(seed)
      const size = { width, height, wrap: seed % 2 === 0 }
      const tiles = Array.from({ length: width * height }, () => (nextInt(rng, 0, 3) > 0 ? 'grass' : 'water'))
      const start = { x: nextInt(rng, 0, width - 1), y: nextInt(rng, 0, height - 1) }
      const want = searchMatching(size, start, tiles, 'grass', createSearchBuffers())
      const got = searchGrass(size, start, tileIndex(size, tiles).grass, createSearchBuffers())
      expect(got.steps).toEqual(want.steps)
      expect([...got.order.slice(0, got.reached)]).toEqual([...want.order.slice(0, want.reached)])
    }
  })
})
