import type { TilePos } from '../../shared/utils/grid'

export interface Activity {
  kind: 'idle' | 'explore' | 'gather' | 'eat' | 'drink' | 'rest'
  target: TilePos | null
  /** The remembered place the activity is aimed at, if any. */
  targetId: string | null
  /** True when an explore target was chosen to discover unknown tiles. */
  seeking: boolean
  /** Remaining tiles to walk, not including the current one. */
  path: TilePos[]
  moveProgress: number
  /** Ticks spent working since arrival. */
  workTicks: number
  /** Whether a critical need or the utility scores chose it. */
  reason: 'priority' | 'utility'
  startedTick: number
}

export function idle(tick: number): Activity {
  return {
    kind: 'idle',
    target: null,
    targetId: null,
    seeking: false,
    path: [],
    moveProgress: 0,
    workTicks: 0,
    reason: 'utility',
    startedTick: tick,
  }
}
