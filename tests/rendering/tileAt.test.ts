import { describe, expect, it } from 'vitest'
import { tileAt } from '../../src/rendering/scenes/tileAt'

const SIZE = { width: 10, height: 8 }

describe('tileAt', () => {
  it('gives the 16-pixel tile under a world position, edges included', () => {
    expect(tileAt(0, 0, SIZE, 16)).toEqual({ x: 0, y: 0 })
    expect(tileAt(15.9, 16, SIZE, 16)).toEqual({ x: 0, y: 1 })
    expect(tileAt(159.9, 127.9, SIZE, 16)).toEqual({ x: 9, y: 7 })
  })

  it('gives null off the map', () => {
    for (const [x, y] of [[-0.1, 0], [0, -0.1], [160, 0], [0, 128]] as const) {
      expect(tileAt(x, y, SIZE, 16)).toBeNull()
    }
  })
})
