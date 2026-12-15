import { listVisible, perceive, type Percepts } from '../../perception/perceive'
import type { WorldState } from '../types'

export function perceptionSystem(world: WorldState): Map<string, Percepts> {
  const things = listVisible(world)
  return new Map(things.humans.map((human) => [human.id, perceive(world, human, things)]))
}
