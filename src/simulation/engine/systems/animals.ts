import { nextInt } from '../../../shared/rng/rng'
import { neighbors4, toIndex } from '../../../shared/utils/grid'
import { listAnimals, listStructures } from '../../selectors'
import { isResting } from '../../world/rest'
import { contains } from '../../world/structures'
import type { WorldState } from '../types'

/**
 * Each deer steps to a neighbouring grass tile outside any shelter, or stays. Grass next to
 * reachable grass is reachable, so a deer never leaves the region it started in. A resting deer
 * (D-113) stays and draws nothing.
 *
 * @param world - The world; on a move tick each deer that is not resting draws once from `animalRng`.
 */
export function animalSystem(world: WorldState): void {
  const { animalRng, map, tick } = world
  if (!animalRng || tick % world.config.animals.moveEveryTicks !== 0) return
  const structures = listStructures(world)
  for (const animal of listAnimals(world)) {
    if (isResting(world, animal.id, world.config.animals.rest)) continue
    const steps = neighbors4(map, animal.pos).filter(
      (pos) => map.tiles[toIndex(map, pos)] === 'grass' && !structures.some((s) => contains(s, pos)),
    )
    // One past the last step means stay.
    const next = steps[nextInt(animalRng, 0, steps.length)]
    if (next) animal.pos = next
  }
}
