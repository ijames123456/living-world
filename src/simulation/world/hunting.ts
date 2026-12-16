/** Taking a deer in the action phase (T-031d). World truth decides whether it happens. */
import { nextInt } from '../../shared/rng/rng'
import { toIndex } from '../../shared/utils/grid'
import type { Animal, Human, SimEvent, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { remember } from '../memory/memory'
import { listStructures } from '../selectors'
import { manhattan } from '../social/pairs'
import { contains } from './structures'
import { reachableFrom } from './validate'

/** A hunter standing where its walk ended; a deer that stepped away is followed by the next decision. */
export function advanceHunt(world: WorldState, human: Human, events: SimEvent[]): void {
  const { tick, config } = world
  const animal = world.animals?.[human.activity.targetId!]
  if (!animal || manhattan(human.position, animal.pos) > 1) {
    human.activity = idle(tick)
    return
  }
  human.activity.workTicks += 1
  if (human.activity.workTicks < config.animals.huntTicks) return
  const { inventory } = human
  inventory.food = Math.min(config.actions.inventoryCapacity, inventory.food + config.animals.meatPerDeer)
  relocate(world, animal, human)
  remember(human.memory, { tick, type: 'hunted' }, config.experienceCapacity)
  events.push({ tick, type: 'human.hunted', actors: [human.id], data: { animalId: animal.id } })
  human.activity = idle(tick)
}

/**
 * Another deer takes the place of the one taken, so the number stays the same: it appears on
 * reachable grass outside shelters and out of the hunter's sight, drawn from the animals' stream.
 */
function relocate(world: WorldState, animal: Animal, hunter: Human): void {
  const { map, config } = world
  const structures = listStructures(world)
  const reached = reachableFrom(map, animal.pos)
  const free = map.tiles.flatMap((tile, index) => {
    if (tile !== 'grass' || !reached[index]) return []
    const pos = { x: index % map.width, y: Math.floor(index / map.width) }
    const hidden = manhattan(pos, hunter.position) > 2 * config.visionRadius
    return hidden && !structures.some((s) => contains(s, pos)) ? [toIndex(map, pos)] : []
  })
  if (free.length === 0) return
  const index = free[nextInt(world.animalRng!, 0, free.length - 1)]!
  animal.pos = { x: index % map.width, y: Math.floor(index / map.width) }
}
