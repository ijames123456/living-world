import type { TilePos } from '../../shared/utils/grid'

export interface Activity {
  /**
   * `gather_wood`: walking to a tree and taking wood (T-030a). No utility score picks it yet.
   * `socialize`: walking to the partner, or waiting for the partner's answer.
   * `converse`: the conversation is running.
   */
  kind:
    | 'idle'
    | 'explore'
    | 'gather'
    | 'gather_wood'
    | 'eat'
    | 'drink'
    | 'rest'
    | 'socialize'
    | 'converse'
  target: TilePos | null
  /**
   * The remembered place the activity is aimed at, if any.
   * For `socialize` and `converse` it is the partner's human id.
   */
  targetId: string | null
  /**
   * `explore`: true when the target was chosen to discover unknown tiles.
   * `socialize` and `converse`: true for the initiator, false for the partner who accepted.
   */
  seeking: boolean
  /** Remaining tiles to walk, not including the current one. */
  path: TilePos[]
  moveProgress: number
  /**
   * Ticks spent working since arrival.
   * `socialize`: ticks waited for an answer; above 0 once the invitation has been made.
   */
  workTicks: number
  /** Whether a critical need or the utility scores chose it. */
  reason: 'priority' | 'utility'
  startedTick: number
  /**
   * `converse`: planned length in ticks, the same on both sides. Missing (older saves)
   * means the middle of the configured range.
   */
  conversationTicks?: number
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
