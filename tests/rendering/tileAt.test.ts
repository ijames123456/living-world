import { describe, expect, it } from 'vitest'
import { tileAt } from '../../src/rendering/scenes/tileAt'

const SIZE = { width: 10, height: 8 }
const JOINED = { ...SIZE, wrap: true }

describe('tileAt', () => {
  it('gives the 16-pixel tile under a world position, edges included', () => {
    expect(tileAt(0, 0, SIZE, 16)).toEqual({ x: 0, y: 0 })
    expect(tileAt(15.9, 16, SIZE, 16)).toEqual({ x: 0, y: 1 })
    expect(tileAt(159.9, 127.9, SIZE, 16)).toEqual({ x: 9, y: 7 })
  })

  it('gives null off a map with hard edges', () => {
    for (const [x, y] of [[-0.1, 0], [0, -0.1], [160, 0], [0, 128]] as const) {
      expect(tileAt(x, y, SIZE, 16)).toBeNull()
    }
  })

  it('folds a position past an edge of a joined map onto the map (D-075)', () => {
    expect(tileAt(-0.1, 0, JOINED, 16)).toEqual({ x: 9, y: 0 })
    expect(tileAt(0, -0.1, JOINED, 16)).toEqual({ x: 0, y: 7 })
    expect(tileAt(160, 0, JOINED, 16)).toEqual({ x: 0, y: 0 })
    expect(tileAt(0, 128, JOINED, 16)).toEqual({ x: 0, y: 0 })
    // A copy a whole map length away, either way, shows the same tile.
    expect(tileAt(159.9 + 160, 127.9 - 128, JOINED, 16)).toEqual({ x: 9, y: 7 })
    expect(tileAt(3 * 16 - 2 * 160, 5 * 16 + 3 * 128, JOINED, 16)).toEqual({ x: 3, y: 5 })
  })

  it('keeps an on-map position as it is on a joined map', () => {
    expect(tileAt(0, 0, JOINED, 16)).toEqual({ x: 0, y: 0 })
    expect(tileAt(159.9, 127.9, JOINED, 16)).toEqual({ x: 9, y: 7 })
  })
})
