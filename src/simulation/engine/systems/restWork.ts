/** Rest, and getting into a shelter. */
import type { TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { createShelterAccess } from '../../world/shelterAccess'
import { occupantsOf, shelterEnteredFrom } from '../../world/shelters'
import { contains } from '../../world/structures'
import type { WorkSpots } from '../../world/workSpots'
import { hasShelterAccess, hasSolidShelters } from '../config'
import type { Human, SimEvent, Structure, WorldState } from '../types'

/**
 * Rests until `restUntil`, gaining energy faster in a shelter. The first tick settles where.
 *
 * @param world - The world to read and change.
 * @param human - The resting human; its energy and activity change.
 * @param events - Receives `human.rested`, and what getting in emits.
 * @param spots - Work tiles, or undefined when they are off.
 */
export function workRest(world: WorldState, human: Human, events: SimEvent[], spots: WorkSpots | undefined): void {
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
 *
 * @param world - The world to read.
 * @param human - The human starting to rest; it may be moved or set idle.
 * @param spots - Work tiles, or undefined when they are off.
 * @param events - Receives what getting in emits.
 * @returns True when the rest goes on.
 */
function startRest(world: WorldState, human: Human, spots: WorkSpots | undefined, events: SimEvent[]): boolean {
  if (!enterShelter(world, human, events)) return false
  return !spots || human.activity.targetId !== null || spots.claim(human)
}

/**
 * The structure covering `tile`, if any. Structures never overlap.
 *
 * @param world - The world whose structures are searched.
 * @param tile - The tile.
 * @returns The structure, or null.
 */
function structureAt(world: WorldState, tile: TilePos): Structure | null {
  for (const structure of Object.values(world.structures)) {
    if (contains(structure, tile)) return structure
  }
  return null
}

/**
 * True unless `config.shelterAccess` is on and the shelter's owner and kin bar this human.
 *
 * @param world - The world to read.
 * @param human - The human wanting in.
 * @param shelter - The shelter.
 * @returns True when the human may rest there.
 */
function mayEnter(world: WorldState, human: Human, shelter: Structure): boolean {
  const access = createShelterAccess(world)
  return access === null || access.mayRest(human.id, shelter)
}

/**
 * Beds this human may fill: fewer for a stranger when `kinReservedPlaces` is set (D-085), else all of them.
 *
 * @param world - The world to read.
 * @param human - The human wanting in.
 * @param shelter - The shelter.
 * @returns The number of places.
 */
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
 *
 * @param world - The world to read.
 * @param human - The human; its activity and memory may change.
 * @param events - Receives `human.shelter_turned_away` when shelter owners are on and it is crowded out.
 * @returns False only when the human stopped.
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
