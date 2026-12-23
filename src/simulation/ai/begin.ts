/** Starts a utility activity along a route. */
import type { TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { DecisionInput } from './decide'

/**
 * Creates a new utility activity that follows `path`, keeping the current move progress.
 * @param input - What the human knows and perceives this tick.
 * @param kind - The kind of activity.
 * @param path - The route, starting with the current tile; its last tile is the target.
 * @param targetId - The id of what is acted on, or null.
 * @param seeking - Whether the trip is after something, e.g. an explore toward a frontier.
 * @returns The activity, with the current tile dropped from its path.
 */
export function begin(
  { self, tick }: DecisionInput,
  kind: Activity['kind'],
  path: TilePos[],
  targetId: string | null = null,
  seeking = false,
): Activity {
  return {
    kind,
    target: path.at(-1)!,
    targetId,
    seeking,
    path: path.slice(1),
    moveProgress: self.activity.moveProgress,
    workTicks: 0,
    reason: 'utility',
    startedTick: tick,
  }
}
