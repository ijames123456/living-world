import type { TilePos } from '../../shared/utils/grid'

export interface Activity {
  kind: 'idle' | 'explore'
  target: TilePos | null
  /** True when the target was chosen to discover unknown tiles. */
  seeking: boolean
  /** Remaining tiles to walk, not including the current one. */
  path: TilePos[]
  moveProgress: number
  startedTick: number
}

export function idle(tick: number): Activity {
  return { kind: 'idle', target: null, seeking: false, path: [], moveProgress: 0, startedTick: tick }
}
