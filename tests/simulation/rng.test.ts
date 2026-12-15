import { describe, expect, it } from 'vitest'
import { createRng, deriveSeed, nextFloat, nextInt } from '../../src/shared/rng/rng'

const take = (seed: number, count: number) => {
  const rng = createRng(seed)
  return Array.from({ length: count }, () => nextFloat(rng))
}

describe('rng', () => {
  it('repeats for the same seed and differs for another', () => {
    expect(take(7, 20)).toEqual(take(7, 20))
    expect(take(7, 20)).not.toEqual(take(8, 20))
  })

  it('continues identically after serialization', () => {
    const rng = createRng(3)
    nextFloat(rng)
    const copy = JSON.parse(JSON.stringify(rng))
    expect(nextFloat(copy)).toBe(nextFloat(rng))
  })

  it('keeps integers inside an inclusive range and reaches both ends', () => {
    const rng = createRng(1)
    const seen = new Set(Array.from({ length: 1000 }, () => nextInt(rng, 2, 5)))
    expect([...seen].sort()).toEqual([2, 3, 4, 5])
  })

  it('derives different seeds per label', () => {
    expect(deriveSeed(1, 'forest')).not.toBe(deriveSeed(1, 'rock'))
    expect(deriveSeed(1, 'forest')).toBe(deriveSeed(1, 'forest'))
  })
})
