import { describe, expect, it } from 'vitest'
import { WHEEL_STEP_MS, WheelSteps } from '../../src/rendering/scenes/WheelSteps'

describe('WheelSteps', () => {
  it('zooms in on wheel up and out on wheel down', () => {
    const wheel = new WheelSteps()
    expect(wheel.step(-100, 0)).toBe(1)
    expect(wheel.step(100, WHEEL_STEP_MS)).toBe(-1)
  })

  it('gives one step for a burst of events', () => {
    const wheel = new WheelSteps()
    const steps = [0, 10, 20, WHEEL_STEP_MS - 1].map((now) => wheel.step(-5, now))
    expect(steps).toEqual([1, 0, 0, 0])
  })

  it('ignores sideways scrolling', () => {
    expect(new WheelSteps().step(0, 0)).toBe(0)
  })
})
