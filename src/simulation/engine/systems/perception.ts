import { listVisible, perceive, type Percepts } from '../../perception/perceive'
import type { WorldState } from '../types'

/**
 * Builds the percepts of every human from one list of the visible things.
 *
 * @param world - The world to read.
 * @returns Percepts by human id.
 */
export function perceptionSystem(world: WorldState): Map<string, Percepts> {
  const things = listVisible(world)
  return new Map(things.humans.map((human) => [human.id, perceive(world, human, things)]))
}
