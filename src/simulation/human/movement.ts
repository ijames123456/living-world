import type { Human } from '../engine/types'

/** Walks along the current path by one tick's worth of movement. */
export function move(human: Human, tilesPerTick: number): void {
  const { activity, status } = human
  if (activity.path.length === 0) return
  activity.moveProgress += tilesPerTick * status.speedMultiplier
  while (activity.moveProgress >= 1 && activity.path.length > 0) {
    human.position = activity.path.shift()!
    activity.moveProgress -= 1
  }
}
