import { describe, expect, it } from 'vitest'
import {
  ANIMAL_FRAMES,
  ANIMAL_PALETTE,
  ANIMAL_SIZE,
  ART_SIZE,
  BERRIES,
  FACINGS,
  HAIR_STYLES,
  HUMAN_PALETTE,
  HUMAN_SIZE,
  lookOf,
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

const framesOf = (sex?: 'female' | 'male', child = false): [string, PixelGrid][] =>
  FACINGS.flatMap((facing) => [
    ...Array.from({ length: WALK_FRAMES }, (_, step): [string, PixelGrid] => [
      `${sex ?? 'no sex'} ${child ? 'child ' : ''}${facing} ${step}`,
      humanGrid(facing, step, { sex, child }),
    ]),
    ...POSES.map((pose): [string, PixelGrid] => [
      `${sex ?? 'no sex'} ${child ? 'child ' : ''}${facing} ${pose}`,
      poseGrid(facing, pose, { sex, child }),
    ]),
  ])

const humans = [...framesOf(), ...framesOf('female'), ...framesOf('male', true), ...framesOf('female', true)]

const animals = Object.entries(ANIMAL_FRAMES).flatMap(([kind, frames]) =>
  frames.map((grid, i): [string, PixelGrid] => [`${kind} ${i}`, grid]),
)

describe('walking', () => {
  it.each([undefined, 'female'] as const)('has a different picture per walk frame for a %s human, child too', (sex) => {
    for (const child of [false, true]) {
      for (const facing of FACINGS) {
        const frames = Array.from({ length: WALK_FRAMES }, (_, step) => humanGrid(facing, step, { sex, child }).join())
        expect(new Set(frames).size, `${facing} ${child}`).toBe(WALK_FRAMES)
      }
    }
  })

  it('mirrors the left walk on the right one', () => {
    for (let step = 0; step < WALK_FRAMES; step++) {
      const mirrored = humanGrid('right', step).map((row) => [...row].reverse().join(''))
      expect(humanGrid('left', step)).toEqual(mirrored)
    }
  })

  it.each(['deer', 'wolf'] as const)('has a standing %s and four walk frames, all different', (kind) => {
    expect(new Set(ANIMAL_FRAMES[kind].map((grid) => grid.join())).size).toBe(5)
  })
})

describe('pixel grids', () => {
  it.each<[string, PixelGrid]>([['water', WATER], ['rock', ROCK], ['berries', BERRIES]])(
    '%s is a full tile in palette colours',
    (_, grid) => {
      expect(grid).toHaveLength(ART_SIZE)
      for (const row of grid) {
        expect(row).toHaveLength(ART_SIZE)
        expect([...row].filter((key) => key !== '.' && !PALETTE[key])).toEqual([])
      }
    },
  )
})

describe('animal pictures', () => {
  it.each(animals)('%s is a full square in palette colours', (_, grid) => {
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: ANIMAL_SIZE }, () => ANIMAL_SIZE))
    expect([...grid.join('')].filter((key) => key !== '.' && !ANIMAL_PALETTE[key])).toEqual([])
  })
})

describe('human pictures', () => {
  const painted = { ...HUMAN_PALETTE, h: '#000', H: '#000' }

  it.each(humans)('%s is a full square in palette colours', (_, grid) => {
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: HUMAN_SIZE }, () => HUMAN_SIZE))
    expect([...grid.join('')].filter((key) => key !== '.' && !painted[key as keyof typeof painted])).toEqual([])
  })

  it.each(['male', 'female'] as const)('draws every hair style of a %s apart, from every side', (sex) => {
    for (const facing of FACINGS) {
      const pictures = HAIR_STYLES[sex].map((style) => humanGrid(facing, 0, { sex, style }).join())
      expect(new Set(pictures).size, facing).toBe(HAIR_STYLES[sex].length)
    }
  })

  it('gives a human the same hair every time, and different humans different hair', () => {
    expect(lookOf('human-7', 'female')).toEqual(lookOf('human-7', 'female'))
    const looks = Array.from({ length: 40 }, (_, i) => lookOf(`human-${i}`))
    expect(new Set(looks.map(({ style }) => style))).toEqual(new Set(HAIR_STYLES.male))
    expect(new Set(looks.map(({ colour }) => colour)).size).toBe(3)
  })

  it('lays a sleeping human down with the eyes shut, whatever it faced', () => {
    for (const person of [{}, { sex: 'female' as const }, { child: true }]) {
      const lying = poseGrid('down', 'lie', person)
      for (const facing of FACINGS) expect(poseGrid(facing, 'lie', person)).toEqual(lying)
      expect(lying.join('')).not.toMatch(/[ew]/)
      // A quarter turn puts standing (x, y) at (y, 31 - x), then the body is moved down to row 28.
      const standing = humanGrid('down', 0, person)
      const eyes = standing.flatMap((row, y) => [...row].flatMap((key, x) => (key === 'e' || key === 'w' ? [{ x, y }] : [])))
      const lid = Math.max(...eyes.map(({ y }) => y))
      const left = Math.min(...standing.map((row) => row.search(/[^.]/)).filter((x) => x >= 0))
      const moved = 28 - (31 - left)
      expect(eyes.length).toBeGreaterThan(0)
      for (const { x, y } of eyes) expect(lying[31 - x + moved]![y]).toBe(y === lid ? 'o' : 's')
      const height = lying.filter((row) => /[^.]/.test(row)).length
      const width = [...lying[0]!].filter((_, x) => lying.some((row) => row[x] !== '.')).length
      expect(width).toBeGreaterThan(height)
    }
  })
})

describe('human sexes', () => {
  it('draws every female frame and pose unlike the male one', () => {
    const male = framesOf('male')
    framesOf('female').forEach(([, grid], i) => expect(grid).not.toEqual(male[i]![1]))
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
      // Lying down, height runs along the row, so the feet and head rows do not apply.
      if (name.endsWith(' lie')) return
      expect(feetRow(child), name).toBe(feetRow(adult))
      expect(headRow(child), name).toBe(headRow(adult) + 4)
    })
  })

  it('keeps the walk frames, the sexes and the poses apart in a child', () => {
    const boy = { sex: 'male', child: true } as const
    for (const facing of FACINGS) {
      expect(humanGrid(facing, 0, boy)).not.toEqual(humanGrid(facing, 1, boy))
      expect(humanGrid(facing, 0, { sex: 'female', child: true })).not.toEqual(humanGrid(facing, 0, boy))
      expect(poseGrid(facing, 'bend', boy)).not.toEqual(humanGrid(facing, 0, boy))
    }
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
