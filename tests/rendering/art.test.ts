import { describe, expect, it } from 'vitest'
import {
  ART_SIZE,
  BERRIES,
  DEER,
  DEER_STEPS,
  FACINGS,
  PALETTE,
  ROCK,
  WALK_FRAMES,
  WATER,
  WOLF,
  WOLF_STEPS,
  countGrid,
  humanGrid,
  poseGrid,
  POSES,
  type PixelGrid,
} from '../../src/rendering/art/pixels'
import { COMPOSED, changedTreeTiles, facingOf, notDrawn, shelterTile, terrainTile } from '../../src/rendering/art/sprites'

const framesOf = (sex?: 'female' | 'male', child = false): [string, PixelGrid][] =>
  FACINGS.flatMap((facing) => [
    ...Array.from({ length: WALK_FRAMES }, (_, step): [string, PixelGrid] => [
      `${sex ?? 'no sex'} ${child ? 'child ' : ''}${facing} ${step}`,
      humanGrid(facing, step, sex, child),
    ]),
    ...POSES.map((pose): [string, PixelGrid] => [
      `${sex ?? 'no sex'} ${child ? 'child ' : ''}${facing} ${pose}`,
      poseGrid(facing, pose, sex, child),
    ]),
  ])

const humans = [...framesOf(), ...framesOf('female'), ...framesOf('male', true), ...framesOf('female', true)]

const stepsOfAnimals = [...DEER_STEPS, ...WOLF_STEPS].map((grid, i): [string, PixelGrid] => [`animal step ${i}`, grid])

describe('walking', () => {
  it.each([undefined, 'female'] as const)('has three different pictures for a %s human, child too', (sex) => {
    for (const child of [false, true]) {
      for (const facing of FACINGS) {
        const frames = [0, 1, 2].map((step) => humanGrid(facing, step, sex, child).join())
        expect(new Set(frames).size, `${facing} ${child}`).toBe(WALK_FRAMES)
      }
    }
  })

  it('mirrors the left walk on the right one', () => {
    for (const step of [0, 1, 2]) {
      const mirrored = humanGrid('right', step).map((row) => [...row].reverse().join(''))
      expect(humanGrid('left', step)).toEqual(mirrored)
    }
  })

  it('moves the legs of deer and wolves', () => {
    expect(new Set([DEER, ...DEER_STEPS].map((grid) => grid.join())).size).toBe(3)
    expect(new Set([WOLF, ...WOLF_STEPS].map((grid) => grid.join())).size).toBe(3)
  })
})

describe('pixel grids', () => {
  it.each<[string, PixelGrid]>([['water', WATER], ['rock', ROCK], ['berries', BERRIES], ['deer', DEER], ['wolf', WOLF], ...stepsOfAnimals, ...humans])(
    '%s is a full tile in palette colours',
    (_, grid) => {
      expect(grid).toHaveLength(ART_SIZE)
      for (const row of grid) {
        expect(row).toHaveLength(ART_SIZE)
        expect([...row].filter((key) => key !== '.' && key !== 'c' && !PALETTE[key])).toEqual([])
      }
    },
  )
})

describe('human sexes', () => {
  it('draws every female frame and pose unlike the male one', () => {
    const male = framesOf('male')
    framesOf('female').forEach(([, grid], i) => expect(grid).not.toEqual(male[i]![1]))
  })

  it('dresses a female in a skirt, with no trousers', () => {
    for (const [, grid] of framesOf('female')) expect(grid.join('')).not.toContain('p')
  })

  it('draws a human with no sex as a male', () => {
    expect(framesOf().map(([, grid]) => grid)).toEqual(framesOf('male').map(([, grid]) => grid))
  })
})

describe('children', () => {
  /** Index of the last row with a pixel in it: where the feet stand. */
  const feetRow = (grid: PixelGrid) => grid.findLastIndex((row) => /[^.]/.test(row))
  const headRow = (grid: PixelGrid) => grid.findIndex((row) => /[^.]/.test(row))

  it.each([undefined, 'male', 'female'] as const)('draws a %s child shorter than an adult, on the same feet', (sex) => {
    const adults = framesOf(sex)
    framesOf(sex, true).forEach(([name, child], i) => {
      const adult = adults[i]![1]
      expect(child, name).not.toEqual(adult)
      expect(feetRow(child), name).toBe(feetRow(adult))
      expect(headRow(child), name).toBe(headRow(adult) + 2)
    })
  })

  it('keeps the walk frames, the sexes and the poses apart in a child', () => {
    for (const facing of FACINGS) {
      expect(humanGrid(facing, 0, 'male', true)).not.toEqual(humanGrid(facing, 1, 'male', true))
      expect(humanGrid(facing, 0, 'female', true)).not.toEqual(humanGrid(facing, 0, 'male', true))
      expect(poseGrid(facing, 'bend', 'male', true)).not.toEqual(humanGrid(facing, 0, 'male', true))
    }
  })

  it('dresses a female child in a skirt, with no trousers', () => {
    for (const [, grid] of framesOf('female', true)) expect(grid.join('')).not.toContain('p')
  })
})

describe('shelter counter', () => {
  it('draws inside/capacity on a plate, every row the same width, in palette colours', () => {
    const grid = countGrid(2, 3)
    expect(grid).toHaveLength(7)
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: 7 }, () => 13))
    expect([...grid.join('')].filter((key) => !PALETTE[key])).toEqual([])
    expect(countGrid(3, 3)).not.toEqual(grid)
    expect(countGrid(10, 12)[0]).toHaveLength(21)
  })
})

describe('picture choice', () => {
  it('gives the same grass for the same tile', () => {
    expect(terrainTile('grass', 7, 9)).toBe(terrainTile('grass', 7, 9))
    expect(terrainTile('water', 7, 9)).toBe(COMPOSED.water)
  })

  it('uses the corners and the door of the shelter', () => {
    expect([shelterTile(0, 0, 3), shelterTile(2, 0, 3), shelterTile(1, 2, 3)]).toEqual([52, 54, 85])
  })

  it('finds a new structure whose id sorts before a drawn one', () => {
    const structures = [{ id: 'shelter-100' }, { id: 'shelter-99' }]
    expect(notDrawn(structures, new Set(['shelter-99']))).toEqual([{ id: 'shelter-100' }])
  })

  it('reports each felled tree tile once and keeps the standing ones', () => {
    const trees = new Set([1, 3, 4])
    expect(changedTreeTiles(trees, ['grass', 'grass', 'water', 'tree', 'grass'])).toEqual([1, 4])
    expect([...trees]).toEqual([3])
    expect(changedTreeTiles(trees, ['grass', 'grass', 'water', 'tree', 'grass'])).toEqual([])
  })

  it('faces the way of the step and keeps it when still', () => {
    const from = { x: 1, y: 1 }
    expect(facingOf(from, { x: 0, y: 1 }, 'down')).toBe('left')
    expect(facingOf(from, { x: 1, y: 0 }, 'down')).toBe('up')
    expect(facingOf(from, from, 'right')).toBe('right')
  })
})
