import { neighbors4, toIndex, type TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { move } from '../../human/movement'
import { remember, rememberBuildFailure } from '../../memory/memory'
import { listHumans } from '../../selectors'
import { advanceConversation, advanceSocialize, endLongChase } from '../../social/conversation'
import { advanceShare } from '../../social/sharing'
import { advanceHunt } from '../../world/hunting'
import { blockArea, contains, siteFits } from '../../world/structures'
import { wasDeclined } from './answers'
import type { Human, SimEvent, Structure, WorldState } from '../types'

/** Advances each activity one tick. This is where world truth decides what works. */
export function actionSystem(world: WorldState, events: SimEvent[]): void {
  for (const human of listHumans(world)) {
    if (gathering(human) && seenEmpty(human)) {
      giveUp(world, human, events)
    } else if (endLongChase(world, human) || endLongHunt(world, human)) {
      continue
    } else if (human.activity.path.length > 0) {
      move(human, world.config.tilesPerTick)
    } else {
      work(world, human, events)
    }
  }
}

/** A chase that never catches up is dropped, like a social one. */
function endLongHunt(world: WorldState, human: Human): boolean {
  const { kind, startedTick, workTicks } = human.activity
  // Ticks spent beside the deer are not part of the chase.
  if (kind !== 'hunt' || world.tick - startedTick - workTicks <= world.config.social.maxChaseTicks) return false
  human.activity = idle(world.tick)
  return true
}

function gathering({ activity }: Human): boolean {
  return activity.kind === 'gather' || activity.kind === 'gather_wood'
}

/** The target bush or tree has been seen empty since this trip began. */
function seenEmpty({ activity, memory }: Human): boolean {
  const place = memory.places[activity.targetId!]!
  return place.lastKnownAmount === 0 && place.lastSeenTick >= activity.startedTick
}

function giveUp(world: WorldState, human: Human, events: SimEvent[]): void {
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

function work(world: WorldState, human: Human, events: SimEvent[]): void {
  switch (human.activity.kind) {
    case 'drink':
      workDrink(world, human, events)
      return
    case 'gather':
      workGather(world, human, events)
      return
    case 'gather_wood':
      workGatherWood(world, human, events)
      return
    case 'eat':
      workEat(world, human, events)
      return
    case 'socialize':
      advanceSocialize(world, human, events, wasDeclined(world, human.id, human.activity.targetId!))
      return
    case 'converse':
      advanceConversation(world, human, events)
      return
    case 'share_food':
      advanceShare(world, human, events)
      return
    case 'hunt':
      advanceHunt(world, human, events)
      return
    case 'rest':
      workRest(world, human, events)
      return
    case 'build':
      workBuild(world, human, events)
      return
  }
}

function workDrink(world: WorldState, human: Human, events: SimEvent[]): void {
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

function workGather(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, inventory } = human
  const { actions } = world.config
  const bush = world.resources[activity.targetId!]!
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

/** Like gathering food, with its own rate and carrying limit (T-030a). */
function workGatherWood(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, inventory } = human
  const { actions } = world.config
  const tree = world.resources[activity.targetId!]!
  if (tree.kind !== 'tree' || tree.amount === 0) {
    giveUp(world, human, events)
    return
  }
  if (inventory.wood >= actions.woodInventoryCapacity) {
    human.activity = idle(world.tick)
    return
  }
  activity.workTicks += 1
  if (activity.workTicks % actions.gatherWoodTicksPerUnit !== 0) return
  tree.amount -= 1
  inventory.wood += 1
  if (tree.amount === 0 || inventory.wood >= actions.woodInventoryCapacity) {
    human.activity = idle(world.tick)
  }
}

function workEat(world: WorldState, human: Human, events: SimEvent[]): void {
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

function workRest(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, needs } = human
  const { actions } = world.config
  const { tick } = world
  if (activity.workTicks === 0 && !enterShelter(world, human)) return
  activity.workTicks += 1
  const sheltered = activity.targetId !== null
  const gain = sheltered ? actions.restInShelterPerTick : actions.restOutsidePerTick
  needs.energy = Math.min(100, needs.energy + gain)
  if (needs.energy < actions.restUntil) return
  events.push({ tick, type: 'human.rested', actors: [human.id], data: { sheltered } })
  human.activity = idle(tick)
}

/** The structure covering `tile`, if any. Structures never overlap. */
function structureAt(world: WorldState, tile: TilePos): Structure | null {
  for (const structure of Object.values(world.structures)) {
    if (contains(structure, tile)) return structure
  }
  return null
}

/** Humans resting inside `shelterId` now. Only those past their first rest tick count. */
function occupants(world: WorldState, shelterId: string, self: Human): number {
  let count = 0
  for (const other of Object.values(world.humans)) {
    const { kind, workTicks, targetId } = other.activity
    if (other !== self && kind === 'rest' && workTicks > 0 && targetId === shelterId) count++
  }
  return count
}

/**
 * On the first tick of a rest (T-030b): a human standing in a shelter with room gets in and
 * rests at the shelter rate; `targetId` then names the shelter, otherwise it is null and the
 * human rests outside. Humans act in id order, so of two arriving at once the smaller id gets
 * in first. A human turned away remembers the shelter as full. If that shelter was the one it
 * came for, it stops, so that its next decision picks another shelter or rests outside, and
 * false is returned.
 */
function enterShelter(world: WorldState, human: Human): boolean {
  const { activity, memory } = human
  const shelter = structureAt(world, human.position)
  if (shelter && occupants(world, shelter.id, human) < world.config.shelterCapacity) {
    activity.targetId = shelter.id
    return true
  }
  if (shelter) {
    const place = memory.places[shelter.id]
    if (place) place.fullSeenTick = world.tick
    if (activity.targetId === shelter.id) {
      human.activity = idle(world.tick)
      return false
    }
  }
  activity.targetId = null
  return true
}

/**
 * Whether a shelter can be built on `site` now (T-030b): the world has fewer than
 * `maxShelters`, the builder carries the wood and stands on the site, and every site tile is
 * grass clear of other structures (with a one-tile gap), bushes and trees.
 */
function canBuild(world: WorldState, human: Human, site: TilePos): boolean {
  const { config, map } = world
  const area = { pos: site, size: config.shelterSize }
  const structures = Object.values(world.structures)
  if (structures.length >= config.maxShelters) return false
  if (human.inventory.wood < config.actions.buildWoodCost || !contains(area, human.position)) return false
  const blocked = new Set<number>()
  for (const structure of structures) blockArea(blocked, map, structure, 1)
  for (const resource of Object.values(world.resources)) {
    if (resource.kind !== 'water' && contains(area, resource.pos)) return false
  }
  return siteFits(map, map.tiles, blocked, area)
}

/**
 * Works on the site; after `buildWorkTicks` spends the wood and adds the shelter (T-030b).
 * The builder knows the new shelter at once; others learn it by seeing it. A site that no
 * longer fits, or a world already at `maxShelters`, ends the activity with nothing built; the
 * builder remembers the failure and the site (`rememberBuildFailure`).
 */
function workBuild(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, inventory, memory } = human
  const { config, tick } = world
  const site = activity.target!
  if (!canBuild(world, human, site)) {
    rememberBuildFailure(memory, site, tick)
    human.activity = idle(tick)
    return
  }
  activity.workTicks += 1
  if (activity.workTicks < config.actions.buildWorkTicks) return
  inventory.wood -= config.actions.buildWoodCost
  const id = `shelter-${world.nextId++}`
  const pos = { ...site }
  world.structures[id] = { id, kind: 'shelter', pos, size: config.shelterSize }
  memory.places[id] = { kind: 'shelter', pos: { ...pos }, size: config.shelterSize, lastSeenTick: tick }
  events.push({ tick, type: 'structure.built', actors: [human.id], data: { structureId: id, pos: { ...pos } } })
  human.activity = idle(tick)
}
