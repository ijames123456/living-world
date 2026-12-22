/**
 * The one way the world is changed from outside (V2.1, D-078). No Creator fact enters `memory`:
 * the only memory written is by `move_human` when it interrupts a conversation, which records
 * that talk for both partners as any interrupted conversation.
 */
import { toIndex, type TilePos } from '../../shared/utils/grid'
import { idle } from '../human/activity'
import { addAdult } from '../human/population'
import { removeHuman } from '../human/life'
import { listAnimals, listHumans, listResources, listStructures, listWolves } from '../selectors'
import { interruptConversation } from '../social/conversation'
import { baseRegion, invalidateBaseRegion } from '../world/base'
import { bushFits, stampBush } from '../world/bushes'
import { shelterEnteredFrom } from '../world/shelters'
import { contains } from '../world/structures'
import { isPassable } from '../world/validate'
import { hasSolidBushes, hasSolidShelters } from './config'
import { refreshStatus } from './systems/needs'
import type { Command, CommandError, SimEvent, WorldState } from './types'

type Of<T extends Command['type']> = Extract<Command, { type: T }>

interface Handler<C extends Command> {
  validate(world: WorldState, command: C): CommandError | null
  /** Called only after `validate` passed. */
  apply(world: WorldState, command: C, events: SimEvent[]): void
}

/** Why no one may be put on `pos`, or null. */
function positionError(world: WorldState, pos: TilePos): CommandError | null {
  const { map } = world
  const inMap =
    Number.isInteger(pos.x) && Number.isInteger(pos.y) &&
    pos.x >= 0 && pos.y >= 0 && pos.x < map.width && pos.y < map.height
  if (!inMap) return 'out_of_map'
  if (!isPassable(map, pos)) return 'not_grass'
  return baseRegion(world)[toIndex(map, pos)] ? null : 'outside_base'
}

function isWholeUpTo(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max
}

/** Why a solid bush (D-082) may not be put on `pos`, or null. */
function solidBushError(world: WorldState, pos: TilePos): CommandError | null {
  if (!bushFits(world.map, world.map.tiles, pos)) return 'bush_crowded'
  const here = (other: TilePos) => other.x === pos.x && other.y === pos.y
  const stoodOn =
    listHumans(world).some((human) => here(human.position)) ||
    listAnimals(world).some((animal) => here(animal.pos)) ||
    listWolves(world).some((wolf) => here(wolf.pos))
  return stoodOn ? 'someone_there' : null
}

const placeFood: Handler<Of<'place_food'>> = {
  validate(world, { pos, amount }) {
    const taken = listResources(world).some((r) => r.pos.x === pos.x && r.pos.y === pos.y)
    // Before the tile check: a solid bush (D-082) is not grass, and 'occupied' says why.
    if (taken && world.map.tiles[toIndex(world.map, pos)] === 'bush') return 'occupied'
    const error = positionError(world, pos)
    if (error) return error
    if (listStructures(world).some((structure) => contains(structure, pos))) return 'in_shelter'
    // A solid shelter's door must stay reachable and its entry tile is never worked (D-080).
    if (hasSolidShelters(world.config) && shelterEnteredFrom(world, pos)) return 'shelter_entry'
    if (taken) return 'occupied'
    const solid = hasSolidBushes(world.config) ? solidBushError(world, pos) : null
    if (solid) return solid
    return isWholeUpTo(amount, world.config.foodCapacity) ? null : 'out_of_range'
  },
  apply(world, { pos, amount }, events) {
    const id = `food-${world.nextId++}`
    world.resources[id] = {
      id,
      kind: 'food',
      pos: { ...pos },
      amount,
      capacity: world.config.foodCapacity,
      regrowProgress: 0,
    }
    if (hasSolidBushes(world.config)) {
      stampBush(world.map, pos)
      invalidateBaseRegion(world.map)
    }
    events.push({
      tick: world.tick,
      type: 'creator.food_placed',
      actors: [],
      data: { resourceId: id, pos: { ...pos }, amount },
    })
  },
}

const setFood: Handler<Of<'set_food'>> = {
  validate(world, { resourceId, amount }) {
    if (!Object.hasOwn(world.resources, resourceId)) return 'unknown_resource'
    const resource = world.resources[resourceId]!
    if (resource.kind !== 'food') return 'not_food'
    return isWholeUpTo(amount, resource.capacity) ? null : 'out_of_range'
  },
  apply(world, { resourceId, amount }, events) {
    const bush = world.resources[resourceId]!
    if (bush.kind !== 'food') return
    const from = bush.amount
    bush.amount = amount
    bush.regrowProgress = 0
    events.push({
      tick: world.tick,
      type: 'creator.food_set',
      actors: [],
      data: { resourceId, from, to: amount },
    })
  },
}

const moveHuman: Handler<Of<'move_human'>> = {
  validate(world, { humanId, pos }) {
    if (!Object.hasOwn(world.humans, humanId)) return 'unknown_human'
    return positionError(world, pos)
  },
  apply(world, { humanId, pos }, events) {
    const human = world.humans[humanId]!
    // Before the move, so the partner remembers where the talk happened, not the destination.
    interruptConversation(world, human, events)
    const from = human.position
    human.position = { ...pos }
    human.activity = idle(world.tick)
    events.push({
      tick: world.tick,
      type: 'creator.human_moved',
      actors: [humanId],
      data: { from: { ...from }, to: { ...pos } },
    })
  },
}

const setNeed: Handler<Of<'set_need'>> = {
  validate(world, { humanId, need, value }) {
    if (!Object.hasOwn(world.humans, humanId)) return 'unknown_human'
    if (!Object.hasOwn(world.humans[humanId]!.needs, need)) return 'unknown_need'
    return isWholeUpTo(value, 100) ? null : 'out_of_range'
  },
  apply(world, { humanId, need, value }, events) {
    const human = world.humans[humanId]!
    const from = human.needs[need]
    human.needs[need] = value
    refreshStatus(world, human, events)
    events.push({
      tick: world.tick,
      type: 'creator.need_set',
      actors: [humanId],
      data: { need, from, to: value },
    })
  },
}

const setTrait: Handler<Of<'set_trait'>> = {
  validate(world, { humanId, trait, value }) {
    if (!Object.hasOwn(world.humans, humanId)) return 'unknown_human'
    if (!Object.hasOwn(world.humans[humanId]!.personality, trait)) return 'unknown_trait'
    const twoDecimals = Math.round(value * 100) / 100 === value
    return twoDecimals && value >= 0 && value <= 1 ? null : 'out_of_range'
  },
  apply(world, { humanId, trait, value }, events) {
    const human = world.humans[humanId]!
    const from = human.personality[trait]
    human.personality[trait] = value
    // With drift on the edit is permanent and inherited (D-091).
    if (human.innate) human.innate[trait] = value
    events.push({
      tick: world.tick,
      type: 'creator.trait_set',
      actors: [humanId],
      data: { trait, from, to: value },
    })
  },
}

const SEXES: ReadonlySet<string> = new Set(['male', 'female'])
const ARCHETYPE_NAMES: ReadonlySet<string> = new Set(['explorer', 'settler', 'social', 'hunter', 'caretaker', 'loner'])

const addHuman: Handler<Of<'add_human'>> = {
  validate(world, { pos, sex, archetype }) {
    const config = world.config.population
    if (!config || !world.population) return 'population_off'
    if (!SEXES.has(sex) || !ARCHETYPE_NAMES.has(archetype)) return 'bad_choice'
    if (listHumans(world).length >= config.maxPopulation) return 'population_full'
    return positionError(world, pos)
  },
  apply(world, { pos, sex, archetype }, events) {
    const human = addAdult(world, world.config.population!, { pos, sex, archetype })
    events.push({ tick: world.tick, type: 'creator.human_added', actors: [human.id], data: { pos: { ...pos } } })
  },
}

const removeHumanCommand: Handler<Of<'remove_human'>> = {
  validate(world, { humanId }) {
    if (!world.population) return 'population_off'
    return Object.hasOwn(world.humans, humanId) ? null : 'unknown_human'
  },
  apply(world, { humanId }, events) {
    // The death record comes first, then the Creator's own line: both name the same human.
    removeHuman(world, humanId, 'removed', events)
    events.push({ tick: world.tick, type: 'creator.human_removed', actors: [humanId], data: {} })
  },
}

const HANDLERS: { [T in Command['type']]: Handler<Of<T>> } = {
  place_food: placeFood,
  set_food: setFood,
  move_human: moveHuman,
  set_need: setNeed,
  set_trait: setTrait,
  add_human: addHuman,
  remove_human: removeHumanCommand,
}

function handlerFor(command: Command): Handler<Command> | null {
  if (!Object.hasOwn(HANDLERS, command.type)) return null
  return HANDLERS[command.type] as Handler<Command>
}

/** Why the command would be rejected now, or null. A pure function of the world. */
export function validateCommand(world: WorldState, command: Command): CommandError | null {
  const handler = handlerFor(command)
  return handler ? handler.validate(world, command) : 'unknown_command'
}

/**
 * Applies and records commands in the order given; a rejected one is skipped and not logged.
 * Returns how many were applied.
 */
export function applyCommands(
  world: WorldState,
  commands: readonly Command[],
  events: SimEvent[],
): number {
  let applied = 0
  for (const command of commands) {
    if (validateCommand(world, command) !== null) continue
    const { creator } = world
    creator.records.push({ seq: creator.nextSeq++, tick: world.tick, command: structuredClone(command) })
    handlerFor(command)!.apply(world, command, events)
    applied += 1
  }
  return applied
}
