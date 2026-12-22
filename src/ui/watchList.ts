import type { HumanView } from '../app/store'
import { isAlarmed } from '../shared/utils/alarm'
import { compareStrings } from '../shared/utils/compare'

/** A human whose HP is under this share of the maximum counts as badly hurt (D-096). */
export const HURT_HP_RATIO = 0.4

const WATCH_LIMIT = 3

/** Why a human is worth watching; the message files hold the text. */
export type WatchReason = 'hunger' | 'thirst' | 'energy' | 'bitten' | 'hurt' | 'building'

/** The needs that put a human on the list. Social is left out on purpose. */
const SURVIVAL_NEEDS = ['hunger', 'thirst', 'energy'] as const

export interface WatchEntry {
  id: string
  name: string
  reason: WatchReason
}

export interface WatchInput {
  humans: readonly HumanView[]
  /** Current world tick. */
  tick: number
  /** Ticks of alarm after a wolf bite; absent without wolves. */
  alarmTicks?: number
  hpMax: number
}

interface Match {
  /** Criterion number, lower is more important. */
  rank: number
  /** Order inside one criterion, lower is more severe. */
  severity: number
  reason: WatchReason
}

/**
 * Picks who is worth following now: at most three humans, one reason each (D-096).
 * Ordered by criterion, then severity, then id (`human-2` before `human-10`).
 *
 * @param input - The humans, the tick, the alarm length and the maximum HP.
 * @returns The entries, most important first; empty when nobody qualifies.
 */
export function watchList({ humans, tick, alarmTicks, hpMax }: Readonly<WatchInput>): WatchEntry[] {
  const found = humans.flatMap((human) => {
    const match = bitten(human, tick, alarmTicks) ?? hurt(human, hpMax) ?? starved(human) ?? building(human)
    return match ? [{ ...match, id: human.id, name: human.identity.name }] : []
  })
  found.sort((a, b) => a.rank - b.rank || a.severity - b.severity || a.id.length - b.id.length || compareStrings(a.id, b.id))
  return found.slice(0, WATCH_LIMIT).map(({ id, name, reason }) => ({ id, name, reason }))
}

/**
 * Criterion 1: a wolf bit the human and the alarm is still running.
 *
 * @param human - The human.
 * @param tick - Current world tick.
 * @param alarmTicks - How long the alarm lasts.
 * @returns The match, most recent bite being the most severe, or null.
 */
function bitten(human: HumanView, tick: number, alarmTicks: number | undefined): Match | null {
  const attackedTick = human.life?.lastAttackedTick
  if (attackedTick === undefined || !isAlarmed(attackedTick, tick, alarmTicks)) return null
  return { rank: 1, severity: -attackedTick, reason: 'bitten' }
}

/**
 * Criterion 2: HP is low. A human without a life has no HP.
 *
 * @param human - The human.
 * @param hpMax - The most HP a human can have.
 * @returns The match, or null.
 */
function hurt(human: HumanView, hpMax: number): Match | null {
  const hp = human.life?.hp
  if (hp === undefined || hp >= hpMax * HURT_HP_RATIO) return null
  return { rank: 2, severity: hp, reason: 'hurt' }
}

/**
 * Criterion 3: hunger, thirst or energy is critical. The lowest of them gives the reason.
 *
 * @param human - The human.
 * @returns The match, or null.
 */
function starved(human: HumanView): Match | null {
  let worst: Match | null = null
  for (const need of SURVIVAL_NEEDS) {
    const value = human.needs[need]
    if (!human.status.critical.includes(need) || (worst && worst.severity <= value)) continue
    worst = { rank: 3, severity: value, reason: need }
  }
  return worst
}

/**
 * Criterion 4: the human is building a shelter.
 *
 * @param human - The human.
 * @returns The match, or null.
 */
function building(human: HumanView): Match | null {
  return human.activity.kind === 'build' ? { rank: 4, severity: 0, reason: 'building' } : null
}
