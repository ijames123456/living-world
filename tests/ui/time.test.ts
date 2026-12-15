import { describe, expect, it } from 'vitest'
import { formatEffectiveSpeed } from '../../src/ui/time'

describe('formatEffectiveSpeed', () => {
  it('shows nothing when there is no measurement', () => {
    expect(formatEffectiveSpeed(256, null)).toBeNull()
  })

  it('shows nothing when the world keeps up, within 90%', () => {
    expect(formatEffectiveSpeed(256, 256)).toBeNull()
    expect(formatEffectiveSpeed(256, 231)).toBeNull()
  })

  it('shows the rounded real speed when it falls behind', () => {
    expect(formatEffectiveSpeed(256, 230)).toBe('ได้จริง ~230×')
    expect(formatEffectiveSpeed(256, 17.4)).toBe('ได้จริง ~17×')
  })

  it('shows <1× instead of rounding down to zero', () => {
    expect(formatEffectiveSpeed(256, 0.4)).toBe('ได้จริง <1×')
  })
})
