import { describe, expect, it } from 'vitest'
import { isAlarmed } from '../../src/shared/utils/alarm'
import { th } from '../../src/ui/i18n/th'
import { formatEffectiveSpeed, formatLastAttack } from '../../src/ui/time'

describe('formatEffectiveSpeed', () => {
  it('shows nothing when there is no measurement', () => {
    expect(formatEffectiveSpeed(256, null, th)).toBeNull()
  })

  it('shows nothing when the world keeps up, within 90%', () => {
    expect(formatEffectiveSpeed(256, 256, th)).toBeNull()
    expect(formatEffectiveSpeed(256, 231, th)).toBeNull()
  })

  it('shows the rounded real speed when it falls behind', () => {
    expect(formatEffectiveSpeed(256, 230, th)).toBe('ได้จริง ~230×')
    expect(formatEffectiveSpeed(256, 17.4, th)).toBe('ได้จริง ~17×')
  })

  it('shows <1× instead of rounding down to zero', () => {
    expect(formatEffectiveSpeed(256, 0.4, th)).toBe('ได้จริง <1×')
  })
})

describe('formatLastAttack', () => {
  it('shows nothing when never attacked', () => {
    expect(formatLastAttack(undefined, 5000, th)).toBeNull()
  })

  it('shows minutes, hours, then days', () => {
    expect(formatLastAttack(4990, 5000, th)).toBe('ถูกหมาป่ากัดล่าสุดเมื่อ 10 นาทีก่อน')
    expect(formatLastAttack(5000 - 150, 5000, th)).toBe('ถูกหมาป่ากัดล่าสุดเมื่อ 2 ชั่วโมงก่อน')
    expect(formatLastAttack(5000 - 3000, 5000, th)).toBe('ถูกหมาป่ากัดล่าสุดเมื่อ 2 วันก่อน')
  })
})

describe('isAlarmed', () => {
  it('holds for alarmTicks after the bite, not at exactly alarmTicks, and not without wolves', () => {
    expect(isAlarmed(100, 1539, 1440)).toBe(true)
    expect(isAlarmed(100, 1540, 1440)).toBe(false)
    expect(isAlarmed(undefined, 1539, 1440)).toBe(false)
    expect(isAlarmed(100, 200, undefined)).toBe(false)
  })
})
