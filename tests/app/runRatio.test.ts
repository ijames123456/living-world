import { describe, expect, it } from 'vitest'
import { RunRatio } from '../../src/app/RunRatio'

describe('RunRatio', () => {
  it('has no value before a window is full', () => {
    const meter = new RunRatio()
    meter.record(10, 5, 100)
    expect(meter.ratio).toBeNull()
  })

  it('is ran over due for the last full window', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 5; i++) meter.record(10, 2, 100)
    expect(meter.ratio).toBeCloseTo(0.2)
  })

  it('stays at 1 when frames carry 0 or 1 tick at low speed', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 10; i++) meter.record(i % 3 === 0 ? 1 : 0, i % 3 === 0 ? 1 : 0, 50)
    expect(meter.ratio).toBe(1)
  })

  it('keeps the old value when a window had nothing due', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 5; i++) meter.record(10, 5, 100)
    for (let i = 0; i < 5; i++) meter.record(0, 0, 100)
    expect(meter.ratio).toBeCloseTo(0.5)
  })

  it('ignores a gap frame such as a returning hidden tab', () => {
    const meter = new RunRatio()
    meter.record(256, 3, 60_000)
    expect(meter.ratio).toBeNull()
    for (let i = 0; i < 5; i++) meter.record(10, 10, 100)
    expect(meter.ratio).toBe(1)
  })

  it('drops the old ratio after a gap frame', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 5; i++) meter.record(10, 3, 100)
    expect(meter.ratio).toBeCloseTo(0.3)
    expect(meter.record(256, 3, 60_000)).toBe(true)
    expect(meter.ratio).toBeNull()
  })

  it('reports whether the ratio changed', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 4; i++) expect(meter.record(10, 5, 100)).toBe(false)
    expect(meter.record(10, 5, 100)).toBe(true)
    for (let i = 0; i < 5; i++) meter.record(10, 5, 100)
    expect(meter.record(10, 5, 1)).toBe(false)
  })

  it('forgets everything on reset', () => {
    const meter = new RunRatio()
    for (let i = 0; i < 5; i++) meter.record(10, 5, 100)
    meter.reset()
    expect(meter.ratio).toBeNull()
  })
})
