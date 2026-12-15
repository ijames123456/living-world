import { describe, expect, it } from 'vitest'
import { SPEEDS, SimulationClock, type Speed } from '../../src/app/SimulationClock'

function ticksIn(speed: Speed, frames: number): number {
  const clock = new SimulationClock()
  clock.speed = speed
  let total = 0
  for (let i = 0; i < frames; i++) total += clock.advance(125)
  return total
}

describe('SimulationClock', () => {
  it('runs one tick per second at 1x and scales with speed', () => {
    expect(ticksIn(1, 80)).toBe(10)
    expect(ticksIn(2, 80)).toBe(20)
    expect(ticksIn(4, 80)).toBe(40)
  })

  it('supports 8x, 16x and 32x', () => {
    expect(ticksIn(8, 80)).toBe(80)
    expect(ticksIn(16, 80)).toBe(160)
    expect(ticksIn(32, 80)).toBe(320)
  })

  it('supports 64x, 128x and 256x', () => {
    expect(SPEEDS).toEqual([1, 2, 4, 8, 16, 32, 64, 128, 256])
    expect(ticksIn(64, 80)).toBe(640)
    expect(ticksIn(128, 80)).toBe(1280)
    expect(ticksIn(256, 80)).toBe(2560)
  })

  it('keeps 256x unclipped at 30 fps', () => {
    const clock = new SimulationClock()
    clock.speed = 256
    let total = 0
    for (let i = 0; i < 30; i++) total += clock.advance(1000 / 30)
    // 1000 / 30 is inexact in floating point, so allow one tick of rounding.
    expect(total).toBeGreaterThanOrEqual(255)
    expect(total).toBeLessThanOrEqual(256)
  })

  it('does not tick while paused and keeps its partial progress', () => {
    const clock = new SimulationClock()
    clock.advance(750)
    clock.paused = true
    expect(clock.advance(10_000)).toBe(0)
    clock.paused = false
    expect(clock.advance(250)).toBe(1)
  })

  it('caps the burst after a long gap', () => {
    const clock = new SimulationClock()
    expect(clock.advance(600_000)).toBe(256)
    expect(clock.advance(0)).toBe(0)
  })
})

describe('SimulationClock alpha', () => {
  it('is the progress towards the next tick and freezes while paused', () => {
    const clock = new SimulationClock()
    clock.advance(1250)
    expect(clock.alpha).toBeCloseTo(0.25)
    clock.paused = true
    clock.advance(500)
    expect(clock.alpha).toBeCloseTo(0.25)
  })
})
