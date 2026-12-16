import { createRng, deriveSeed, nextInt } from '../../shared/rng/rng'
import { toPos } from '../../shared/utils/grid'
import type { Animal, WorldState } from '../engine/types'

/**
 * Puts deer on distinct grass tiles that `reached` marks and `blocked` does not hold (T-031c).
 * Their stream and ids are their own, so `rng`, `nextId` and everything else stay as they are
 * in a world without animals.
 */
export function placeAnimals(world: WorldState, reached: readonly boolean[], blocked: ReadonlySet<number>): void {
  const { map, config } = world
  const free: number[] = []
  map.tiles.forEach((tile, index) => {
    if (tile === 'grass' && reached[index] && !blocked.has(index)) free.push(index)
  })
  const rng = createRng(deriveSeed(world.seed, 'animals'))
  const animals: Record<string, Animal> = {}
  for (let i = 1; i <= config.animals.count && free.length > 0; i++) {
    const [index] = free.splice(nextInt(rng, 0, free.length - 1), 1)
    const id = `deer-${i}`
    animals[id] = { id, kind: 'deer', pos: toPos(map, index!) }
  }
  world.animals = animals
  world.animalRng = rng
}
