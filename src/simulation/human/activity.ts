import type { TilePos } from '../../shared/utils/grid'

export interface Activity {
  /**
   * `gather_wood`: walking to grass beside a `tree` tile and chopping it (D-073); `targetId` is
   * null. Picked only to build (T-030b).
   * `build`: walking to a site and building a shelter there (T-030b); `target` is the site's top-left.
   * `rest`: `targetId` is the shelter planned, and once resting the shelter the human got into,
   * or null when resting outside (T-030b).
   * `socialize`: walking to the partner, or waiting for the partner's answer.
   * `converse`: the conversation is running.
   * `share_food`: walking to a hungry human to give it one food (D-069).
   * `hunt`: walking to a deer and taking it (T-031d); `targetId` is the deer.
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
    | 'share_food'
    | 'hunt'
    | 'build'
  target: TilePos | null
  /**
   * The remembered place the activity is aimed at, if any.
   * For `socialize`, `converse` and `share_food` it is the other human's id.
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
  /**
   * `socialize` and `converse`, requester side only: the shelter the human asks to use. The host
   * answers when the conversation completes (SHELTER_ACCESS.md 9.3).
   */
  askShelterId?: string
}

/**
 * Makes a fresh idle activity: no target, no path, no progress.
 * @param tick Tick the activity starts.
 * @returns A new activity object.
 */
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
