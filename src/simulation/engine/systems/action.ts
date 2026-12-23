import { neighbors4, toIndex } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { move } from '../../human/movement'
import { listHumans } from '../../selectors'
import { advanceConversation, advanceSocialize, endLongChase } from '../../social/conversation'
import { advanceShare } from '../../social/sharing'
import { advanceHunt } from '../../world/hunting'
import { createWorkSpots, type WorkSpots } from '../../world/workSpots'
import { hasSolidBushes, hasSolidShelters } from '../config'
import { wasDeclined } from './answers'
import { workBuild } from './buildWork'
import { giveUp, workDrink, workEat, workGather, workGatherWood } from './resourceWork'
import { workRest } from './restWork'
import type { Human, SimEvent, WorldState } from '../types'

export { treeToChop } from './resourceWork'

/**
 * Advances each activity one tick. This is where world truth decides what works.
 *
 * @param world - The world; humans, resources, structures and map may change.
 * @param events - Receives what the actions emit.
 */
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

/**
 * One tick of walking. With work tiles a walker stops before a held tile, and takes its own.
 *
 * @param world - The world, read for speed and tick.
 * @param human - The walker; its position and activity change.
 * @param walls - Map each step is checked against, or undefined when nothing is solid.
 * @param spots - Work tiles, or undefined when they are off.
 */
function walk(world: WorldState, human: Human, walls: Parameters<typeof move>[2], spots: WorkSpots | undefined): void {
  if (!spots) {
    move(human, world.config.tilesPerTick, walls)
    return
  }
  move(human, world.config.tilesPerTick, walls, { blocked: (next) => spots.blocks(human, next), tick: world.tick })
  if (human.activity.path.length === 0) spots.arrived(human)
}

/**
 * A chase that never catches up is dropped, like a social one.
 *
 * @param world - The world, read for the tick and `maxChaseTicks`.
 * @param human - The human; set idle when a hunt is over the limit.
 * @returns True when a hunt was dropped.
 */
function endLongHunt(world: WorldState, human: Human): boolean {
  const { kind, startedTick, workTicks } = human.activity
  // Ticks spent beside the deer are not part of the chase.
  if (kind !== 'hunt' || world.tick - startedTick - workTicks <= world.config.social.maxChaseTicks) return false
  human.activity = idle(world.tick)
  return true
}

/**
 * Checks whether the human is on a gather activity.
 *
 * @param human - The human.
 * @returns True when it is.
 */
function gathering({ activity }: Human): boolean {
  return activity.kind === 'gather'
}

/**
 * Walking to chop wood, but memory no longer shows a tree beside the chopping spot: someone
 * felled it and the human has seen the grass (D-073). It stops with no event; a felled tree
 * is not an empty place, it is gone.
 *
 * @param world - The world, read for the map size and edges.
 * @param human - The human, read for its activity and remembered tiles.
 * @returns True when the trip should stop.
 */
function treesGoneFromMemory(world: WorldState, { activity, memory }: Human): boolean {
  if (activity.kind !== 'gather_wood' || activity.path.length === 0) return false
  const { map } = world
  return !neighbors4(map, activity.target!).some((pos) => memory.tiles[toIndex(map, pos)] === 'tree')
}

/**
 * The target bush has been seen empty since this trip began.
 *
 * @param human - A gathering human that remembers its target.
 * @returns True when that memory shows the bush empty.
 */
function seenEmpty({ activity, memory }: Human): boolean {
  const place = memory.places[activity.targetId!]!
  return place.lastKnownAmount === 0 && place.lastSeenTick >= activity.startedTick
}

/**
 * Does one tick of work for the current activity; other activity kinds do nothing.
 *
 * @param world - The world to change.
 * @param human - The human, with nothing left to walk.
 * @param events - Receives what the work emits.
 * @param spots - Work tiles, or undefined when they are off.
 */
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
