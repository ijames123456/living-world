import type { RngState } from '../../shared/rng/rng'
import type { SimConfig } from '../engine/config'
import type { Human } from '../engine/types'
import type { Activity } from '../human/activity'
import type { Memory } from '../memory/memory'
import type { Percepts } from '../perception/perceive'
import { chooseExplorePath, isFrontier } from './explore'

/** Everything a decision may use. The world itself is deliberately absent (D-016). */
export interface DecisionInput {
  self: Readonly<
    Pick<Human, 'id' | 'personality' | 'needs' | 'position' | 'inventory' | 'status' | 'activity'>
  >
  percepts: Percepts
  memory: Readonly<Memory>
  config: SimConfig
  tick: number
  rng: RngState
}

/** Returns a new activity, or null to carry on with the current one. */
export function decide({ self, memory, config, tick, rng }: DecisionInput): Activity | null {
  const size = { width: config.mapSize, height: config.mapSize }
  const { activity } = self
  // No time limit: re-picking a far target every so often makes humans dither.
  const stillExploring =
    activity.kind === 'explore' &&
    activity.path.length > 0 &&
    // A roam has no frontier to lose; a frontier trip ends once it is seen.
    (isFrontier(size, memory, activity.target!) || !activity.seeking)
  if (stillExploring) return null

  const path = chooseExplorePath(size, memory, self.position, self.personality, rng, config)
  if (!path) return null
  const target = path[path.length - 1]!
  return {
    kind: 'explore',
    target,
    seeking: isFrontier(size, memory, target),
    path: path.slice(1),
    moveProgress: activity.moveProgress,
    startedTick: tick,
  }
}
