/** Work on water and resources: drink, gather, chop wood and eat. */
import { manhattan, neighbors4, toIndex, type TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { remember } from '../../memory/memory'
import { chopTree, woodLeft } from '../../world/trees'
import { hasSolidBushes } from '../config'
import type { Human, SimEvent, WorldState } from '../types'

/**
 * Gives up a gather trip: remembers the bush as empty and sets the human idle.
 *
 * @param world - The world, read for the tick and experience capacity.
 * @param human - The human; its memory and activity change.
 * @param events - Receives `human.found_empty`.
 */
export function giveUp(world: WorldState, human: Human, events: SimEvent[]): void {
  const placeId = human.activity.targetId!
  const place = human.memory.places[placeId]!
  place.lastKnownAmount = 0
  place.lastSeenTick = world.tick
  remember(
    human.memory,
    { tick: world.tick, type: 'found_empty', placeId },
    world.config.experienceCapacity,
  )
  events.push({
    tick: world.tick,
    type: 'human.found_empty',
    actors: [human.id],
    data: { placeId },
  })
  human.activity = idle(world.tick)
}

/**
 * Drinks beside water until `drinkUntil`; a human with no water beside it stops.
 *
 * @param world - The world, read for the map and settings.
 * @param human - The drinker; its thirst, memory and activity change.
 * @param events - Receives `human.drank`.
 */
export function workDrink(world: WorldState, human: Human, events: SimEvent[]): void {
  const { needs, position, memory } = human
  const { actions, experienceCapacity } = world.config
  const { tick, map } = world
  if (!neighbors4(map, position).some((p) => map.tiles[toIndex(map, p)] === 'water')) {
    human.activity = idle(tick)
    return
  }
  needs.thirst = Math.min(100, needs.thirst + actions.drinkPerTick)
  if (needs.thirst < actions.drinkUntil) return
  remember(memory, { tick, type: 'drank' }, experienceCapacity)
  events.push({ tick, type: 'human.drank', actors: [human.id], data: { thirst: needs.thirst } })
  human.activity = idle(tick)
}

/**
 * Takes food from the target bush, one unit every `gatherTicksPerUnit`, until the bush is empty
 * or the inventory full. A bush already empty is given up.
 *
 * @param world - The world; the bush loses food.
 * @param human - The gatherer; its inventory and activity change.
 * @param events - Receives `human.found_empty`.
 */
export function workGather(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, inventory } = human
  const { actions } = world.config
  const bush = world.resources[activity.targetId!]!
  // A solid bush (D-082) is gathered from a tile directly beside it; from anywhere else the
  // human stops with no event and decides again.
  if (hasSolidBushes(world.config) && manhattan(world.map, human.position, bush.pos) !== 1) {
    human.activity = idle(world.tick)
    return
  }
  if (bush.kind !== 'food' || bush.amount === 0) {
    giveUp(world, human, events)
    return
  }
  activity.workTicks += 1
  if (activity.workTicks % actions.gatherTicksPerUnit !== 0) return
  bush.amount -= 1
  inventory.food += 1
  if (bush.amount === 0 || inventory.food >= actions.inventoryCapacity) {
    human.activity = idle(world.tick)
  }
}

/**
 * The tree tile beside `pos` to chop (D-073): the first in `neighbors4` order that has
 * already been chopped, otherwise the first tree. -1 when no tree stands beside `pos`.
 *
 * @param world - The world, read for the map and wood left.
 * @param pos - Where the chopper stands.
 * @returns The tile index, or -1.
 */
export function treeToChop(world: WorldState, pos: TilePos): number {
  const { map } = world
  let first = -1
  for (const next of neighbors4(map, pos)) {
    const index = toIndex(map, next)
    if (map.tiles[index] !== 'tree') continue
    if (woodLeft(world, index) < world.config.woodPerTree) return index
    if (first < 0) first = index
  }
  return first
}

/**
 * Chops a tree beside the human, like `workDrink` drinks beside water (D-073), at its own
 * rate and up to its own carrying limit (T-030a). With no tree beside it, which happens when
 * another human felled the last one first, the human stops. A felled tree becomes grass; the
 * human goes on with another tree beside it, if any.
 *
 * @param world - The world; the chopped tree changes.
 * @param human - The chopper; its inventory and activity change.
 */
export function workGatherWood(world: WorldState, human: Human): void {
  const { activity, inventory } = human
  const { actions } = world.config
  const tree = treeToChop(world, human.position)
  if (tree < 0 || inventory.wood >= actions.woodInventoryCapacity) {
    human.activity = idle(world.tick)
    return
  }
  activity.workTicks += 1
  if (activity.workTicks % actions.gatherWoodTicksPerUnit !== 0) return
  chopTree(world, tree)
  inventory.wood += 1
  if (inventory.wood >= actions.woodInventoryCapacity) human.activity = idle(world.tick)
}

/**
 * Eats one carried food every `eatTicksPerUnit`, until `eatUntil` or none is left.
 *
 * @param world - The world, read for the tick and settings.
 * @param human - The eater; its hunger, inventory, memory and activity change.
 * @param events - Receives `human.ate` for each unit.
 */
export function workEat(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, needs, inventory, memory } = human
  const { actions, experienceCapacity } = world.config
  const { tick } = world
  activity.workTicks += 1
  if (activity.workTicks % actions.eatTicksPerUnit !== 0) return
  inventory.food -= 1
  needs.hunger = Math.min(100, needs.hunger + actions.foodValue)
  remember(memory, { tick, type: 'ate' }, experienceCapacity)
  events.push({ tick, type: 'human.ate', actors: [human.id], data: { hunger: needs.hunger } })
  if (inventory.food === 0 || needs.hunger >= actions.eatUntil) human.activity = idle(tick)
}
