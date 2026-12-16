import { describe, expect, it } from 'vitest'
import { facingOf } from '../../src/rendering/art/sprites'
import {
  copyOffsets,
  interpolate,
  unwrapNear,
  wrappedDistance,
} from '../../src/rendering/scenes/wrapView'
import { axisDelta, wrapAxis } from '../../src/shared/utils/grid'

const size = { width: 256, height: 256 }

describe('drawing a joined map (D-075)', () => {
  it('folds coordinates and takes the short way round', () => {
    expect(wrapAxis(-0.25, 256)).toBe(255.75)
    expect(wrapAxis(4096, 4096)).toBe(0)
    expect(axisDelta(255, 0, 256, true)).toBe(1)
    expect(axisDelta(0, 255, 256, true)).toBe(-1)
    expect(axisDelta(0, 255, 256, false)).toBe(255)
  })

  it('moves a walker one tile across the seam instead of across the map', () => {
    expect(interpolate(255, 0, 0.5, 256, true)).toBe(255.5)
    expect(interpolate(0, 255, 0.5, 256, true)).toBe(255.5)
    expect(interpolate(0, 255, 0.75, 256, true)).toBe(255.25)
    expect(interpolate(10, 12, 0.5, 256, true)).toBe(11)
    // Hard edges: as before.
    expect(interpolate(255, 0, 0.5, 256, false)).toBe(127.5)
  })

  it('faces the way of a step across the seam', () => {
    const from = { x: 0, y: 5 }
    const to = { x: 255, y: 5 }
    expect(facingOf(from, unwrapNear(from, to, size, true), 'down')).toBe('left')
    expect(facingOf(from, unwrapNear(from, to, size, false), 'down')).toBe('right')
    expect(facingOf({ x: 3, y: 255 }, unwrapNear({ x: 3, y: 255 }, { x: 3, y: 0 }, size, true), 'up')).toBe('down')
  })

  it('needs one copy beside the view while the view is narrower than the map', () => {
    expect(copyOffsets(1920, 4096)).toEqual([0, 1])
    expect(copyOffsets(4096, 4096)).toEqual([0, 1])
    expect(copyOffsets(5120, 4096)).toEqual([0, 1, 2])
  })

  it('measures click distance across the seam', () => {
    const px = { width: 4096, height: 4096 }
    expect(wrappedDistance({ x: 2, y: 8 }, { x: 4094, y: 8 }, px, true)).toBe(4)
    expect(wrappedDistance({ x: 2, y: 8 }, { x: 4094, y: 8 }, px, false)).toBe(4092)
  })
})
