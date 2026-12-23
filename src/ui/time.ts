import type { Messages } from './i18n/messages'

/**
 * The day and clock of a tick; one tick is one simulated minute.
 *
 * @param tick - The world tick.
 * @param messages - The language to write in.
 * @returns For example day 2, 03:04.
 */
export function formatTime(tick: number, messages: Messages): string {
  /**
   * Writes a clock part with two digits.
   *
   * @param n - Hours or minutes.
   * @returns The padded number.
   */
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = Math.floor(tick / 1440) + 1
  return messages.date(day, `${pad(Math.floor(tick / 60) % 24)}:${pad(tick % 60)}`)
}

/**
 * Whole days lived at a tick.
 *
 * @param bornTick - Tick of birth.
 * @param tick - The later tick.
 * @returns The number of days.
 */
export function ageInDays(bornTick: number, tick: number): number {
  return Math.floor((tick - bornTick) / 1440)
}

/**
 * How long ago a wolf bit a human.
 *
 * @param attackedTick - Tick of the last bite.
 * @param tick - Current world tick.
 * @param messages - The language to write in.
 * @returns The sentence, or null when it was never bitten.
 */
export function formatLastAttack(attackedTick: number | undefined, tick: number, messages: Messages): string | null {
  if (attackedTick === undefined) return null
  const minutes = Math.max(0, tick - attackedTick)
  if (minutes < 60) return messages.lastAttack.minutes(minutes)
  if (minutes < 1440) return messages.lastAttack.hours(Math.floor(minutes / 60))
  return messages.lastAttack.days(Math.floor(minutes / 1440))
}

/**
 * The real speed, shown only when the world falls clearly behind the chosen one.
 *
 * @param selected - The chosen speed.
 * @param effective - The measured speed, or null before it is known.
 * @param messages - The language to write in.
 * @returns The note, or null when the world keeps up.
 */
export function formatEffectiveSpeed(selected: number, effective: number | null, messages: Messages): string | null {
  if (effective === null || effective >= selected * 0.9) return null
  return effective < 1 ? messages.controls.realSpeedBelowOne : messages.controls.realSpeed(Math.round(effective))
}
