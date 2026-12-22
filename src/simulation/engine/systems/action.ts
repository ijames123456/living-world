import { distance, manhattan, neighbors4, toIndex, type TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { move } from '../../human/movement'
import { remember, rememberBuildFailure, rememberShelterTiles } from '../../memory/memory'
import { listAnimals, listHumans } from '../../selectors'
import { advanceConversation, advanceSocialize, endLongChase } from '../../social/conversation'
import { advanceShare } from '../../social/sharing'
import { invalidateBaseRegion } from '../../world/base'
import { advanceHunt } from '../../world/hunting'
import { createShelterAccess } from '../../world/shelterAccess'
import { entryOf, occupantsOf, ringFits, ringOf, shelterEnteredFrom, stampShelter } from '../../world/shelters'
import { blockArea, contains, siteFits } from '../../world/structures'
import { chopTree, woodLeft } from '../../world/trees'
import { createWorkSpots, type WorkSpots } from '../../world/workSpots'
import { hasShelterAccess, hasSolidBushes, hasSolidShelters } from '../config'
import { wasDeclined } from './answers'
import type { Human, SimEvent, Structure, WorldState } from '../types'

/** Advances each activity one tick. This is where world truth decides what works. */
export function actionSystem(world: WorldState, events: SimEvent[]): void {
  // Solid shelters (D-080): a step is checked against the map.
  const solid = hasSolidShelters(world.config) || hasSolidBushes(world.config)
  const walls = solid ? { map: world.map, tick: world.tick } : undefined
  // One human per work tile (D-080): who holds which tile, rebuilt every tick.
  const spots = createWorkSpots(world)
  for (const human of listHumans(world)) {
    if (gathering(human) && seenEmpty(human)) {
      giveUp(world, human, events)
    } else if (treesGoneFromMemory(world, human)) {
      human.activity = idle(world.tick)
    } else if (endLongChase(world, human) || endLongHunt(world, human)) {
      continue
    } else if (human.activity.path.length > 0) {
      walk(world, human, walls, spots)
    } else if (!spots || spots.settle(human)) {
      work(world, human, events, spots)
    }
  }
}

/** One tick of walking. With work tiles a walker stops before a held tile, and takes its own. */
function walk(world: WorldState, human: Human, walls: Parameters<typeof move>[2], spots: WorkSpots | undefined): void {
  if (!spots) {
    move(human, world.config.tilesPerTick, walls)
    return
  }
  move(human, world.config.tilesPerTick, walls, { blocked: (next) => spots.blocks(human, next), tick: world.tick })
  if (human.activity.path.length === 0) spots.arrived(human)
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
  return activity.kind === 'gather'
}

/**
 * Walking to chop wood, but memory no longer shows a tree beside the chopping spot: someone
 * felled it and the human has seen the grass (D-073). It stops with no event; a felled tree
 * is not an empty place, it is gone.
 */
function treesGoneFromMemory(world: WorldState, { activity, memory }: Human): boolean {
  if (activity.kind !== 'gather_wood' || activity.path.length === 0) return false
  const { map } = world
  return !neighbors4(map, activity.target!).some((pos) => memory.tiles[toIndex(map, pos)] === 'tree')
}

/** The target bush has been seen empty since this trip began. */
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

function work(world: WorldState, human: Human, events: SimEvent[], spots: WorkSpots | undefined): void {
  switch (human.activity.kind) {
    case 'drink':
      workDrink(world, human, events)
      return
    case 'gather':
      workGather(world, human, events)
      return
    case 'gather_wood':
      workGatherWood(world, human)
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
      workRest(world, human, events, spots)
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
 */
function workGatherWood(world: WorldState, human: Human): void {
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

function workRest(world: WorldState, human: Human, events: SimEvent[], spots: WorkSpots | undefined): void {
  const { activity, needs } = human
  const { actions } = world.config
  const { tick } = world
  if (activity.workTicks === 0 && !startRest(world, human, spots, events)) return
  activity.workTicks += 1
  const sheltered = activity.targetId !== null
  const gain = sheltered ? actions.restInShelterPerTick : actions.restOutsidePerTick
  needs.energy = Math.min(100, needs.energy + gain)
  if (needs.energy < actions.restUntil) return
  events.push({ tick, type: 'human.rested', actors: [human.id], data: { sheltered } })
  human.activity = idle(tick)
}

/**
 * The first rest tick: into a shelter if there is room. With work tiles (D-080) a human resting
 * outside holds its tile, so one turned away at a door, or standing where another works, steps aside.
 */
function startRest(world: WorldState, human: Human, spots: WorkSpots | undefined, events: SimEvent[]): boolean {
  if (!enterShelter(world, human, events)) return false
  return !spots || human.activity.targetId !== null || spots.claim(human)
}

/** The structure covering `tile`, if any. Structures never overlap. */
function structureAt(world: WorldState, tile: TilePos): Structure | null {
  for (const structure of Object.values(world.structures)) {
    if (contains(structure, tile)) return structure
  }
  return null
}

/** True unless `config.shelterAccess` is on and the shelter's owner and kin bar this human. */
function mayEnter(world: WorldState, human: Human, shelter: Structure): boolean {
  const access = createShelterAccess(world)
  return access === null || access.mayRest(human.id, shelter)
}

/** Beds this human may fill: fewer for a stranger when `kinReservedPlaces` is set (D-085), else all of them. */
function placesFor(world: WorldState, human: Human, shelter: Structure): number {
  return createShelterAccess(world)?.placesFor(human.id, shelter) ?? world.config.shelterCapacity
}

/**
 * On the first tick of a rest (T-030b): a human standing in a shelter with room gets in and
 * rests at the shelter rate; `targetId` then names the shelter, otherwise it is null and the
 * human rests outside. Humans act in id order, so of two arriving at once the smaller id gets
 * in first. A human turned away remembers the shelter as full. One the shelter's owner and kin bar
 * (`config.shelterAccess`) is not entered and is not remembered as full, because it is not. If that shelter was the one it
 * came for, it stops, so that its next decision picks another shelter or rests outside, and
 * false is returned.
 */
function enterShelter(world: WorldState, human: Human, events: SimEvent[]): boolean {
  const { activity, memory } = human
  // A solid shelter is entered only from the tile outside its door, and the human stays on that
  // tile while inside (D-080).
  const shelter = hasSolidShelters(world.config)
    ? shelterEnteredFrom(world, human.position)
    : structureAt(world, human.position)
  const allowed = shelter !== null && mayEnter(world, human, shelter)
  if (shelter && allowed && occupantsOf(world, shelter.id, human) < placesFor(world, human, shelter)) {
    activity.targetId = shelter.id
    return true
  }
  if (shelter) {
    // A shelter the human may not use (SHELTER_ACCESS.md R3) is not full, so it is not marked.
    const place = memory.places[shelter.id]
    if (place && allowed) place.fullSeenTick = world.tick
    // For PR 3 to count who is crowded out (SHELTER_ACCESS.md 9.11 item 3); off with the feature.
    if (allowed && hasShelterAccess(world.config)) {
      events.push({ tick: world.tick, type: 'human.shelter_turned_away', actors: [human.id], data: { shelterId: shelter.id } })
    }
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
 * grass clear of other structures (with a one-tile gap) and bushes. A solid shelter (D-080) is
 * built from its entry tile, and its ring must be grass with no bush on the entry tile.
 */
function canBuild(world: WorldState, human: Human, site: TilePos): boolean {
  const { config, map } = world
  const area = { pos: site, size: config.shelterSize }
  const structures = Object.values(world.structures)
  if (structures.length >= config.maxShelters) return false
  if (human.inventory.wood < config.actions.buildWoodCost || !atWorkTile(world, human, area)) return false
  const blocked = new Set<number>()
  for (const structure of structures) blockArea(blocked, map, structure, 1)
  const bushes = new Set<number>()
  for (const resource of Object.values(world.resources)) {
    if (resource.kind !== 'food') continue
    if (contains(area, resource.pos)) return false
    bushes.add(toIndex(map, resource.pos))
  }
  if (!siteFits(map, map.tiles, blocked, area)) return false
  return !hasSolidShelters(config) || ringFits(map, map.tiles, bushes, area)
}

/** The builder stands on the site, or on its entry tile when shelters are solid (D-080). */
function atWorkTile(world: WorldState, human: Human, area: Pick<Structure, 'pos' | 'size'>): boolean {
  if (!hasSolidShelters(world.config)) return contains(area, human.position)
  const entry = entryOf(world.map, area)
  return entry?.x === human.position.x && entry.y === human.position.y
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
  const shelter: Structure = { id, kind: 'shelter', pos, size: config.shelterSize, builderId: human.id, level: 0 }
  world.structures[id] = shelter
  memory.places[id] = { kind: 'shelter', pos: { ...pos }, size: config.shelterSize, lastSeenTick: tick }
  if (hasSolidShelters(config)) raiseWalls(world, human, shelter)
  events.push({ tick, type: 'structure.built', actors: [human.id], data: { structureId: id, pos: { ...pos } } })
  human.activity = idle(tick)
}

/**
 * Makes a finished shelter solid (D-080): its tiles become `structure` on the map and in the
 * builder's memory, and every human and deer standing on it is moved off.
 */
function raiseWalls(world: WorldState, builder: Human, shelter: Structure): void {
  stampShelter(world.map, shelter)
  invalidateBaseRegion(world.map)
  rememberShelterTiles(builder.memory, world.map, shelter)
  moveOffFootprint(world, shelter)
}

/**
 * Moves humans, then deer, each in id order, from the shelter's tiles to the nearest ring tile
 * not yet taken, ties in ring order; the entry tile is used last. A human that was walking stops
 * and decides again; one that was working on the spot goes on. Building needs a ring of grass,
 * so every ring tile is grass and on the map.
 */
function moveOffFootprint(world: WorldState, shelter: Structure): void {
  const { map, tick } = world
  const entry = entryOf(map, shelter)
  const ring = ringOf(map, shelter).filter((tile): tile is TilePos => tile !== null)
  const doorLast = [
    ...ring.filter((tile) => tile.x !== entry?.x || tile.y !== entry.y),
    ...ring.filter((tile) => tile.x === entry?.x && tile.y === entry.y),
  ]
  const taken = new Set<number>()
  for (const human of listHumans(world)) taken.add(toIndex(map, human.position))
  for (const animal of listAnimals(world)) taken.add(toIndex(map, animal.pos))
  const place = (from: TilePos): TilePos => {
    const free = doorLast.filter((tile) => !taken.has(toIndex(map, tile)))
    const options = free.length > 0 ? free : doorLast
    // Strictly nearer wins, so a tie keeps the earlier tile.
    const to = options.reduce(
      (best, tile) => (distance(map, from, tile) < distance(map, from, best) ? tile : best),
      options[0]!,
    )
    taken.add(toIndex(map, to))
    return { ...to }
  }
  for (const human of listHumans(world)) {
    if (!contains(shelter, human.position)) continue
    human.position = place(human.position)
    if (human.activity.path.length > 0) human.activity = idle(tick)
  }
  for (const animal of listAnimals(world)) {
    if (contains(shelter, animal.pos)) animal.pos = place(animal.pos)
  }
}
