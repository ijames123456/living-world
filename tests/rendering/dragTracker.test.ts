import { describe, expect, it } from 'vitest'
import { CLICK_TOLERANCE, DragTracker } from '../../src/rendering/scenes/DragTracker'

describe('DragTracker', () => {
  it('reports movement since the last call', () => {
    const drag = new DragTracker()
    drag.start(10, 10)
    expect(drag.move(15, 8)).toEqual({ dx: 5, dy: -2 })
    expect(drag.move(16, 8)).toEqual({ dx: 1, dy: 0 })
  })

  it('ignores movement before a drag has started', () => {
    expect(new DragTracker().move(5, 5)).toEqual({ dx: 0, dy: 0 })
  })

  it('treats a release without real movement as a click', () => {
    const drag = new DragTracker()
    drag.start(10, 10)
    drag.move(10 + CLICK_TOLERANCE, 10)
    expect(drag.end()).toBe(true)
  })

  it('is past a click only after moving beyond the tolerance', () => {
    const drag = new DragTracker()
    expect(drag.pastClick).toBe(false)
    drag.start(0, 0)
    drag.move(CLICK_TOLERANCE, 0)
    expect(drag.pastClick).toBe(false)
    drag.move(CLICK_TOLERANCE + 1, 0)
    expect(drag.pastClick).toBe(true)
    drag.end()
    expect(drag.pastClick).toBe(false)
  })

  it('treats a long move as a drag, and a stray release as nothing', () => {
    const drag = new DragTracker()
    drag.start(0, 0)
    drag.move(30, 0)
    expect(drag.end()).toBe(false)
    expect(drag.end()).toBe(false)
    expect(drag.dragging).toBe(false)
  })
})
