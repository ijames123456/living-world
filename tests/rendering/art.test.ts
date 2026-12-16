import { describe, expect, it } from 'vitest'
import {
  ART_SIZE,
  BERRIES,
  DEER,
  FACINGS,
  PALETTE,
  ROCK,
  WALK_FRAMES,
  WATER,
  countGrid,
  humanGrid,
  poseGrid,
  POSES,
  type PixelGrid,
} from '../../src/rendering/art/pixels'
import { COMPOSED, changedTreeTiles, facingOf, notDrawn, shelterTile, terrainTile } from '../../src/rendering/art/sprites'

const framesOf = (sex?: 'female' | 'male'): [string, PixelGrid][] =>
  FACINGS.flatMap((facing) => [
    ...Array.from({ length: WALK_FRAMES }, (_, step): [string, PixelGrid] => [
      `${sex ?? 'no sex'} ${facing} ${step}`,
      humanGrid(facing, step, sex),
    ]),
    ...POSES.map((pose): [string, PixelGrid] => [`${sex ?? 'no sex'} ${facing} ${pose}`, poseGrid(facing, pose, sex)]),
  ])

const humans = [...framesOf(), ...framesOf('female')]

describe('pixel grids', () => {
  it.each<[string, PixelGrid]>([['water', WATER], ['rock', ROCK], ['berries', BERRIES], ['deer', DEER], ...humans])(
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
