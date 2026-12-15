import { describe, expect, it } from 'vitest'
import { measureSeed } from './metrics'

describe('balance metrics', () => {
  it('is deterministic for one seed', () => {
    expect(measureSeed(3, 300)).toEqual(measureSeed(3, 300))
  })
})
