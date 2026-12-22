/** Taking a deer in the action phase (T-031d). World truth decides whether it happens. */
import { nextInt } from '../../shared/rng/rng'
import { manhattan, toIndex, toPos } from '../../shared/utils/grid'
import type { Animal, Human, SimEvent, WorldState } from '../engine/types'
import { idle } from '../human/activity'
import { remember } from '../memory/memory'
import { listStructures } from '../selectors'
import { contains } from './structures'
import { reachableFrom } from './validate'

/**
 * A hunter standing where its walk ended; a deer that stepped away is followed by the next decision.
 *
 * @param world The world; on a kill the deer is moved and `animalRng` may advance.
 * @param human A human whose activity is a hunt. Its activity advances or ends; on a kill its food
 *   rises up to the inventory capacity and a memory is added, which may evict an older one.
 * @param events List a `human.hunted` event is appended to on a kill.
 */
export function advanceHunt(world: WorldState, human: Human, events: SimEvent[]): void {
  const { tick, config } = world
  const animal = world.animals?.[human.activity.targetId!]
  if (!animal || manhattan(world.map, human.position, animal.pos) > 1) {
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
 *
 * The same animal is moved, more than `2 * visionRadius` steps (Manhattan) from the hunter and
 * reachable from its old tile.
 *
 * @param world The world, which must have `animalRng`; one draw is taken unless no tile qualifies.
 * @param animal The deer, whose position is replaced; it stays put when no tile qualifies.
 * @param hunter The human the new tile must be out of sight of.
 */
function relocate(world: WorldState, animal: Animal, hunter: Human): void {
  const { map, config } = world
  const structures = listStructures(world)
  const reached = reachableFrom(map, animal.pos)
  const free = map.tiles.flatMap((tile, index) => {
    if (tile !== 'grass' || !reached[index]) return []
    const pos = toPos(map, index)
    const hidden = manhattan(world.map, pos, hunter.position) > 2 * config.visionRadius
    return hidden && !structures.some((s) => contains(s, pos)) ? [toIndex(map, pos)] : []
  })
  if (free.length === 0) return
  const index = free[nextInt(world.animalRng!, 0, free.length - 1)]!
  animal.pos = toPos(map, index)
}
