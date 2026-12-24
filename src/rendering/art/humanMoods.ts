/**
 * What a human shows besides its activity: a flinch when bitten, a slump when a need is critical,
 * and breathing and looking about while it stands. Rendering only; nothing here affects the simulation.
 */
import { stretchAt } from './idleLoop'
import type { Pose } from './pixels'

/** How long a bitten human flinches, in real time. */
export const FLINCH_MS = 500

export interface Mood {
  readonly pose: Pose | 'stand'
  /** A side it turns to for a moment; absent keeps the way it faces. */
  readonly turn?: 'left' | 'right'
}

/** What a standing human does, over and over, in real time whatever the simulation speed. */
const IDLE: readonly (Mood & { readonly ms: number })[] = [
  { ms: 1400, pose: 'stand' },
  { ms: 800, pose: 'breathe' },
  { ms: 1400, pose: 'stand' },
  { ms: 800, pose: 'breathe' },
  { ms: 1200, pose: 'stand', turn: 'left' },
  { ms: 1000, pose: 'stand' },
  { ms: 800, pose: 'breathe' },
  { ms: 1200, pose: 'stand', turn: 'right' },
]

/**
 * Says whether a human is still flinching.
 *
 * @param nowMs - The time.
 * @param hurtAtMs - When it was last bitten, on the same clock.
 * @returns True for `FLINCH_MS` after the bite.
 */
export const isFlinching = (nowMs: number, hurtAtMs: number | undefined): boolean =>
  hurtAtMs !== undefined && nowMs - hurtAtMs < FLINCH_MS

export interface MoodState {
  readonly id: string
  readonly nowMs: number
  readonly hurtAtMs?: number | undefined
  /** A need is critical. */
  readonly weary: boolean
}

/**
 * Picks the mood of a human that stands with no activity to show: a flinch wins over a slump, and
 * a slump over idling.
 *
 * @param state - What it feels now.
 * @returns The pose and the side it turns to.
 */
export function moodOf({ id, nowMs, hurtAtMs, weary }: MoodState): Mood {
  if (isFlinching(nowMs, hurtAtMs)) return { pose: 'flinch' }
  if (weary) return { pose: 'weary' }
  return stretchAt(IDLE, id, nowMs).stretch
}
