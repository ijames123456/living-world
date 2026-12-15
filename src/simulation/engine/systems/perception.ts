import { perceive, type Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import type { WorldState } from '../types'

export function perceptionSystem(world: WorldState): Map<string, Percepts> {
  return new Map(listHumans(world).map((human) => [human.id, perceive(world, human)]))
}
