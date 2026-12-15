import { neighbors4, toIndex } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { move } from '../../human/movement'
import { remember } from '../../memory/memory'
import { listHumans, listStructures } from '../../selectors'
import { advanceConversation, advanceSocialize, endLongChase } from '../../social/conversation'
import { contains } from '../../world/structures'
import { wasDeclined } from './answers'
import type { Human, SimEvent, WorldState } from '../types'

/** Advances each activity one tick. This is where world truth decides what works. */
export function actionSystem(world: WorldState, events: SimEvent[]): void {
  for (const human of listHumans(world)) {
    if (human.activity.kind === 'gather' && seenEmpty(human)) {
      giveUp(world, human, events)
    } else if (endLongChase(world, human)) {
      continue
    } else if (human.activity.path.length > 0) {
      move(human, world.config.tilesPerTick)
    } else {
      work(world, human, events)
    }
  }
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

function work(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, needs, inventory, position, memory } = human
  const { actions, experienceCapacity } = world.config
  const { tick, map } = world
  const actors = [human.id]
  const finish = () => {
    human.activity = idle(tick)
  }

  switch (activity.kind) {
    case 'drink': {
      if (!neighbors4(map, position).some((p) => map.tiles[toIndex(map, p)] === 'water')) {
        finish()
        return
      }
      needs.thirst = Math.min(100, needs.thirst + actions.drinkPerTick)
      if (needs.thirst < actions.drinkUntil) return
      remember(memory, { tick, type: 'drank' }, experienceCapacity)
      events.push({ tick, type: 'human.drank', actors, data: { thirst: needs.thirst } })
      finish()
      return
    }
    case 'gather': {
      const bush = world.resources[activity.targetId!]!
      if (bush.kind !== 'food' || bush.amount === 0) {
        giveUp(world, human, events)
        return
      }
      activity.workTicks += 1
      if (activity.workTicks % actions.gatherTicksPerUnit !== 0) return
      bush.amount -= 1
      inventory.food += 1
      if (bush.amount === 0 || inventory.food >= actions.inventoryCapacity) finish()
      return
    }
    case 'eat': {
      activity.workTicks += 1
      if (activity.workTicks % actions.eatTicksPerUnit !== 0) return
      inventory.food -= 1
      needs.hunger = Math.min(100, needs.hunger + actions.foodValue)
      remember(memory, { tick, type: 'ate' }, experienceCapacity)
      events.push({ tick, type: 'human.ate', actors, data: { hunger: needs.hunger } })
      if (inventory.food === 0 || needs.hunger >= actions.eatUntil) finish()
      return
    }
    case 'socialize':
      advanceSocialize(world, human, events, wasDeclined(world, human.id, activity.targetId!))
      return
    case 'converse':
      advanceConversation(world, human, events)
      return
    case 'rest': {
      const sheltered = listStructures(world).some((s) => contains(s, position))
      const gain = sheltered ? actions.restInShelterPerTick : actions.restOutsidePerTick
      needs.energy = Math.min(100, needs.energy + gain)
      if (needs.energy < actions.restUntil) return
      events.push({ tick, type: 'human.rested', actors, data: { sheltered } })
      finish()
      return
    }
  }
}
