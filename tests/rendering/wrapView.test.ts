import { describe, expect, it } from 'vitest'
import { facingOf } from '../../src/rendering/art/sprites'
import {
  copyInView,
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

describe('copyInView', () => {
  const shows = (scroll: number, zoom: number) =>
    [0, 1].map((offset) => copyInView(offset, { scroll, view: 1920, zoom }, 4096, 32))

  it('needs only one copy away from the seam', () => {
    expect(shows(1000, 1)).toEqual([true, false])
  })

  it('needs both copies across the seam', () => {
    expect(shows(3000, 1)).toEqual([true, true])
  })

  it('narrows the view about its centre when zoomed in', () => {
    // At zoom 4 the view is 480 wide and starts 720 past the scroll.
    expect(shows(2500, 4)).toEqual([true, false])
    expect(shows(3000, 4)).toEqual([true, true])
    expect(shows(4000, 4)).toEqual([false, true])
  })

  it('keeps a copy whose sprites reach into the view', () => {
    expect(shows(4096 - 1920 - 32, 1)).toEqual([true, false])
    expect(shows(4096 - 1920 - 31, 1)).toEqual([true, true])
  })
})
