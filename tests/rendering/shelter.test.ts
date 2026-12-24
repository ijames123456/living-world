import { describe, expect, it } from 'vitest'
import { SHELTER_ART_SIZE, SHELTER_PALETTE, shelterGrid } from '../../src/rendering/art/shelterPixels'

const grid = shelterGrid()
const at = (x: number, y: number) => grid[y]![x]!

describe('shelter picture', () => {
  it('is one square picture that uses only its own palette', () => {
    expect(grid).toHaveLength(SHELTER_ART_SIZE)
    expect(grid.map((row) => row.length)).toEqual(grid.map(() => SHELTER_ART_SIZE))
    expect([...grid.join('')].filter((key) => key !== '.' && !SHELTER_PALETTE[key])).toEqual([])
  })

  it('has thatch over a log wall with the door in the middle of the bottom tile row', () => {
    expect(at(30, 40)).toMatch(/[yYz]/)
    expect(at(24, 75)).toMatch(/[gh]/)
    expect([at(48, 70), at(48, 85)]).toEqual(['d', 'd'])
    expect(at(36, 75)).toBe('F')
  })

  it('leaves the ground showing in the corners', () => {
    const last = SHELTER_ART_SIZE - 1
    expect([at(0, 0), at(last, 0), at(0, last), at(last, last)]).toEqual(['.', '.', '.', '.'])
  })
})
