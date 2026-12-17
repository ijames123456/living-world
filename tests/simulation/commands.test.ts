import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig } from '../../src/app/newGameOptions'
import type { SimConfig } from '../../src/simulation/engine/config'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import { applyCommands, validateCommand } from '../../src/simulation/engine/commands'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Command, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans, listResources } from '../../src/simulation/selectors'
import { baseRegion } from '../../src/simulation/world/base'
import { chopTree } from '../../src/simulation/world/trees'

const WORLDS = [
  ['default', () => createWorld({ seed: 1 })],
  ['New Game', () => createWorld({ seed: 1, sim: noWolves(toSimConfig(normalizeOptions({ ...PRESETS.normal }))) })],
] as const

/** These tests are not about wolves (T-043 C4). */
function noWolves(sim: SimConfig): SimConfig {
  delete sim.wolves
  return sim
}

function apply(world: WorldState, command: Command): SimEvent[] {
  const events: SimEvent[] = []
  applyCommands(world, [command], events)
  return events
}

/** The first tile a bush can be placed on. */
function freeTile(world: WorldState): TilePos {
  for (let y = 0; y < world.map.height; y++) {
    for (let x = 0; x < world.map.width; x++) {
      const command: Command = { type: 'place_food', pos: { x, y }, amount: 1 }
      if (validateCommand(world, command) === null) return { x, y }
    }
  }
  throw new Error('no free tile')
}

function firstBush(world: WorldState) {
  return listResources(world).find((resource) => resource.kind === 'food')!
}

/** Puts two humans side by side in a conversation that has run for `ticks`. */
function converse(world: WorldState, ticks: number): [Human, Human] {
  const [a, b] = listHumans(world) as [Human, Human]
  b.position = { x: a.position.x + 1, y: a.position.y }
  for (const [self, other, seeking] of [[a, b, true], [b, a, false]] as const) {
    self.activity = {
      ...self.activity,
      kind: 'converse',
      targetId: other.id,
      seeking,
      workTicks: ticks,
      conversationTicks: 20,
    }
  }
  return [a, b]
}

describe.each(WORLDS)('commands in a %s world', (_name, make) => {
  it('places a bush with a new id, without drawing from the RNG', () => {
    const world = make()
    const pos = freeTile(world)
    const { nextId } = world
    const streams = JSON.stringify([world.rng, world.animalRng])
    const events = apply(world, { type: 'place_food', pos, amount: 2 })
    expect(world.resources[`food-${nextId}`]).toMatchObject({ kind: 'food', pos, amount: 2 })
    expect(JSON.stringify([world.rng, world.animalRng])).toBe(streams)
    expect(events.map((event) => event.type)).toEqual(['creator.food_placed'])
    expect(world.creator.records).toHaveLength(1)
    expect(world.creator.records[0]).toMatchObject({ seq: 1, tick: 0 })
  })

  it('sets the amount of a bush', () => {
    const world = make()
    const bush = firstBush(world)
    const events = apply(world, { type: 'set_food', resourceId: bush.id, amount: 0 })
    expect(world.resources[bush.id]).toMatchObject({ amount: 0, regrowProgress: 0 })
    expect(events[0]).toMatchObject({ type: 'creator.food_set', data: { to: 0 } })
  })

  it('moves a human, sets it idle and keeps its inventory and memory', () => {
    const world = make()
    const human = listHumans(world)[0]!
    human.inventory = { food: 2, wood: 1 }
    const memory = JSON.stringify(human.memory)
    const pos = freeTile(world)
    apply(world, { type: 'move_human', humanId: human.id, pos })
    expect(human.position).toEqual(pos)
    expect(human.activity.kind).toBe('idle')
    expect(human.inventory).toEqual({ food: 2, wood: 1 })
    expect(JSON.stringify(human.memory)).toBe(memory)
  })

  it('sets a need and refreshes the status at once, reporting it only once', () => {
    const world = make()
    const { id } = listHumans(world)[0]!
    const first = apply(world, { type: 'set_need', humanId: id, need: 'thirst', value: 0 })
    expect(world.humans[id]!.status.critical).toEqual(['thirst'])
    expect(world.humans[id]!.status.speedMultiplier).toBe(world.config.needs.starvingSpeed)
    expect(first.map((event) => event.type)).toEqual(['human.need_critical', 'creator.need_set'])
    const again = apply(world, { type: 'set_need', humanId: id, need: 'thirst', value: 0 })
    expect(again.map((event) => event.type)).toEqual(['creator.need_set'])
  })

  it('sets a trait', () => {
    const world = make()
    const { id } = listHumans(world)[0]!
    apply(world, { type: 'set_trait', humanId: id, trait: 'courage', value: 0.25 })
    expect(world.humans[id]!.personality.courage).toBe(0.25)
  })

  it('rejects invalid commands without changing or logging anything', () => {
    const world = make()
    const { id } = listHumans(world)[0]!
    const bush = firstBush(world)
    const free = freeTile(world)
    const water = listResources(world).find((resource) => resource.kind === 'water')!
    const treeIndex = world.map.tiles.indexOf('tree')
    const tree = { x: treeIndex % world.map.width, y: Math.floor(treeIndex / world.map.width) }
    const region = baseRegion(world)
    const island = world.map.tiles.findIndex((tile, i) => tile === 'grass' && !region[i])
    const cases: [Command, string][] = [
      [{ type: 'place_food', pos: { x: -1, y: 0 }, amount: 1 }, 'out_of_map'],
      [{ type: 'place_food', pos: { x: 0.5, y: 0 }, amount: 1 }, 'out_of_map'],
      [{ type: 'place_food', pos: water.pos, amount: 1 }, 'not_grass'],
      [{ type: 'place_food', pos: bush.pos, amount: 1 }, 'occupied'],
      [{ type: 'place_food', pos: tree, amount: 1 }, 'not_grass'],
      [{ type: 'place_food', pos: free, amount: 99 }, 'out_of_range'],
      [{ type: 'set_food', resourceId: 'constructor', amount: 1 }, 'unknown_resource'],
      [{ type: 'set_food', resourceId: water.id, amount: 1 }, 'not_food'],
      [{ type: 'set_food', resourceId: bush.id, amount: 1.5 }, 'out_of_range'],
      [{ type: 'move_human', humanId: 'human-999', pos: free }, 'unknown_human'],
      [{ type: 'set_need', humanId: id, need: 'joy' as never, value: 1 }, 'unknown_need'],
      [{ type: 'set_need', humanId: id, need: 'hunger', value: 101 }, 'out_of_range'],
      [{ type: 'set_trait', humanId: id, trait: 'luck' as never, value: 0 }, 'unknown_trait'],
      [{ type: 'set_trait', humanId: id, trait: 'courage', value: 0.123 }, 'out_of_range'],
      [{ type: 'fly' } as never, 'unknown_command'],
    ]
    if (island >= 0) {
      const pos = { x: island % world.map.width, y: Math.floor(island / world.map.width) }
      cases.push([{ type: 'move_human', humanId: id, pos }, 'outside_base'])
    }
    const before = JSON.stringify(world)
    for (const [command, error] of cases) {
      expect(validateCommand(world, command)).toBe(error)
      expect(apply(world, command)).toEqual([])
    }
    expect(JSON.stringify(world)).toBe(before)
  })

  it('gives the same world whether a command goes through tick or between ticks', () => {
    const viaTick = make()
    const between = make()
    const command: Command = { type: 'place_food', pos: freeTile(viaTick), amount: 3 }
    tick(viaTick, [command])
    apply(between, command)
    tick(between)
    expect(JSON.stringify(viaTick)).toBe(JSON.stringify(between))
  })
})

describe('commands and places', () => {
  it('accepts the tile of a felled tree, also with the base region already cached', () => {
    const world = createWorld({ seed: 1 })
    const region = baseRegion(world)
    const index = world.map.tiles.findIndex(
      (tile, i) => tile === 'tree' && region[i - 1] === true && i % world.map.width > 0,
    )
    const pos = { x: index % world.map.width, y: Math.floor(index / world.map.width) }
    while (!chopTree(world, index));
    expect(validateCommand(world, { type: 'place_food', pos, amount: 1 })).toBeNull()
  })

  it('refuses a bush inside a shelter', () => {
    const world = createWorld({ seed: 1 })
    const shelter = Object.values(world.structures)[0]!
    expect(validateCommand(world, { type: 'place_food', pos: shelter.pos, amount: 1 })).toBe('in_shelter')
  })

  it('rejects every position when there is no base', () => {
    const world = createWorld({ seed: 1 })
    const pos = freeTile(world)
    const copy = structuredClone(world)
    copy.structures = {}
    expect(validateCommand(copy, { type: 'place_food', pos, amount: 1 })).toBe('outside_base')
    expect(copy.map.tiles[toIndex(copy.map, pos)]).toBe('grass')
  })
})

describe('moving a human who is talking', () => {
  it.each([0, 1])('ends the conversation when side %i is moved, keeping the old position', (side) => {
    const world = createWorld({ seed: 1 })
    const pair = converse(world, 5)
    const moved = pair[side]!
    const other = pair[1 - side]!
    const old = { ...moved.position }
    const events = apply(world, { type: 'move_human', humanId: moved.id, pos: freeTile(world) })
    expect(events.map((event) => event.type)).toContain('human.conversed')
    expect(other.activity.kind).toBe('idle')
    expect(other.memory.humans[moved.id]!.lastSeenPos).toEqual(old)
  })

  it('records one conversation when both are moved at one boundary', () => {
    const world = createWorld({ seed: 1 })
    const [a, b] = converse(world, 5)
    const pos = freeTile(world)
    const events: SimEvent[] = []
    applyCommands(
      world,
      [
        { type: 'move_human', humanId: a.id, pos },
        { type: 'move_human', humanId: b.id, pos },
      ],
      events,
    )
    expect(events.filter((event) => event.type === 'human.conversed')).toHaveLength(1)
  })
})
