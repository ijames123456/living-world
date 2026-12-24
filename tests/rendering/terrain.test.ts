import { describe, expect, it } from 'vitest'
import { TERRAIN_PALETTE, TERRAIN_SIZE, type PixelGrid } from '../../src/rendering/art/pixels'
import { ALL_WATER, shoreGrid, waterGrid } from '../../src/rendering/art/shorePixels'
import { bushGrid, grassGrid, pineGrid, rockGrid } from '../../src/rendering/art/terrainPixels'
import { TerrainSheet, terrainLook, waterMask } from '../../src/rendering/art/terrainTiles'
import type { Tile, TileMap } from '../../src/simulation/engine/types'

const mapOf = (rows: readonly string[], wrap = false): TileMap => {
  const kinds: Record<string, Tile> = { '.': 'grass', '~': 'water', T: 'tree', R: 'rock' }
  return { width: rows[0]!.length, height: rows.length, wrap, tiles: [...rows.join('')].map((c) => kinds[c]!) }
}

const WATER_KEYS = new Set(['w', 'W', 'l', 'i', 'F'])
const isWater = (grid: PixelGrid, x: number, y: number) => WATER_KEYS.has(grid[y]![x]!)
const last = TERRAIN_SIZE - 1

describe('terrain pictures', () => {
  const ground: [string, PixelGrid][] = [
    ['grass', grassGrid('plain')],
    ['tuft', grassGrid('tuft')],
    ['flower', grassGrid('flower')],
    ['water', waterGrid()],
    ['shore', shoreGrid(0b000_111_111, grassGrid('plain'))],
  ]
  const objects: [string, PixelGrid][] = [
    ['pine', pineGrid()],
    ['rock', rockGrid()],
    ['bush', bushGrid(false)],
    ['berry bush', bushGrid(true)],
  ]

  it.each([...ground, ...objects])('%s is a full square in palette colours', (_, grid) => {
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: TERRAIN_SIZE }, () => TERRAIN_SIZE))
    expect([...grid.join('')].filter((key) => key !== '.' && !TERRAIN_PALETTE[key])).toEqual([])
  })

  it.each(ground)('%s leaves no hole', (_, grid) => {
    expect(grid.join('')).not.toContain('.')
  })

  it('shows berries only on a bush with food', () => {
    expect(bushGrid(true).join('')).toContain('e')
    expect(bushGrid(false).join('')).not.toContain('e')
  })
})

describe('water edge', () => {
  // Water to the right of the middle tile: bits 2, 5 and 8.
  const right = 0b100_100_100

  it('reads the nine tiles around a position', () => {
    expect(waterMask(mapOf(['..~', '..~', '..~']), { x: 1, y: 1 })).toBe(right)
    expect(waterMask(mapOf(['~~', '~~']), { x: 0, y: 0 })).toBe(ALL_WATER)
  })

  it('wraps round a joined map and repeats the last tile past a hard edge', () => {
    const rows = ['...~', '...~', '...~']
    expect(waterMask(mapOf(rows, true), { x: 0, y: 1 })).toBe(0b001_001_001)
    expect(waterMask(mapOf(rows), { x: 0, y: 1 })).toBe(0)
  })

  it('runs from the dry tile into the wet one with a single edge in every row', () => {
    const land = shoreGrid(right, grassGrid('plain'))
    const water = shoreGrid(0b110_110_110, grassGrid('plain'))
    for (let y = 0; y < TERRAIN_SIZE; y++) {
      const row = [land, water].flatMap((grid) => Array.from({ length: TERRAIN_SIZE }, (_, x) => isWater(grid, x, y)))
      expect(row[0], `row ${y}`).toBe(false)
      expect(row.at(-1), `row ${y}`).toBe(true)
      expect(row.filter((wet, x) => x > 0 && wet !== row[x - 1]), `row ${y}`).toHaveLength(1)
    }
  })

  it('rounds the corner of a single water tile and bites into no far land', () => {
    const pool = shoreGrid(0b000_010_000, grassGrid('plain'))
    expect(isWater(pool, 16, 16)).toBe(true)
    for (const [x, y] of [[0, 0], [last, 0], [0, last], [last, last]] as const) expect(isWater(pool, x, y)).toBe(false)
  })
})

describe('terrain sheet', () => {
  it('draws each look once, after the two bushes', () => {
    const map = mapOf(['...', '.T.', '..R'])
    const sheet = new TerrainSheet()
    const frames = [terrainLook(map, 1, 1), terrainLook(map, 2, 2), terrainLook(map, 1, 1)].map((look) => sheet.frameOf(look))
    expect(frames).toEqual([2, 3, 2])
    expect(sheet.pictures()).toHaveLength(4)
  })

  it('gives a structure tile the same grass every time', () => {
    const map = mapOf(['...', '...'])
    expect(terrainLook(map, 2, 1)).toEqual(terrainLook(map, 2, 1))
    expect(terrainLook({ ...map, tiles: map.tiles.map(() => 'structure' as const) }, 1, 1).standing).toBe('none')
  })
})
