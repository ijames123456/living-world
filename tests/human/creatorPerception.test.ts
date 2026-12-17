/** What inhabitants notice of a Creator command (V2.1 design section 3, D-078). */
import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig } from '../../src/app/newGameOptions'
import type { SimConfig } from '../../src/simulation/engine/config'
import { distance, toIndex, type TilePos } from '../../src/shared/utils/grid'
import { applyCommands, validateCommand } from '../../src/simulation/engine/commands'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { tick } from '../../src/simulation/engine/tick'
import type { Activity, Command, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { listAnimals, listHumans, listResources, listStructures } from '../../src/simulation/selectors'
import { baseRegion } from '../../src/simulation/world/base'
import { blockArea, siteFits } from '../../src/simulation/world/structures'

/** The `normal` New Game config without wolves, which these tests are not about (T-043 C4). */
function newGameSim(): SimConfig {
  const sim = toSimConfig(normalizeOptions({ ...PRESETS.normal }))
  delete sim.wolves
  return sim
}

const world1 = () => createWorld({ seed: 1 })

function apply(world: WorldState, command: Command): void {
  expect(validateCommand(world, command)).toBeNull()
  applyCommands(world, [command], [])
}

function act(world: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  actionSystem(world, events)
  return events
}

function doing(world: WorldState, human: Human, activity: Partial<Activity>): void {
  human.activity = { ...idle(world.tick), ...activity }
}

/** A tile that can take a bush and is farther than sight, plus a margin, from every human. */
function farTile(world: WorldState): TilePos {
  const { width } = world.map
  const humans = listHumans(world)
  const index = baseRegion(world).findIndex((reached, i) => {
    const pos = { x: i % width, y: Math.floor(i / width) }
    return (
      reached &&
      humans.every((h) => distance(world.map, h.position, pos) > world.config.visionRadius + 3) &&
      validateCommand(world, { type: 'place_food', pos, amount: 1 }) === null
    )
  })
  return { x: index % width, y: Math.floor(index / width) }
}

/** A tile beside `pos` that can take a bush. */
function nearTile(world: WorldState, pos: TilePos): TilePos {
  for (let r = 1; r < world.config.visionRadius; r++) {
    for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
      const near = { x: pos.x + dx, y: pos.y + dy }
      if (validateCommand(world, { type: 'place_food', pos: near, amount: 1 }) === null) return near
    }
  }
  throw new Error('no free tile near')
}

describe('a placed bush', () => {
  it('is discovered next tick like any bush, when it is in view', () => {
    const world = world1()
    tick(world)
    const human = listHumans(world)[0]!
    const id = `food-${world.nextId}`
    apply(world, { type: 'place_food', pos: nearTile(world, human.position), amount: 2 })
    expect(human.memory.places[id]).toBeUndefined()
    tick(world)
    expect(human.memory.places[id]).toMatchObject({ kind: 'food', lastKnownAmount: 2 })
    expect(human.memory.experiences).toContainEqual({ tick: world.tick, type: 'discovered', what: 'food' })
  })

  it('is not known to anyone who cannot see it', () => {
    const world = world1()
    tick(world)
    const id = `food-${world.nextId}`
    apply(world, { type: 'place_food', pos: farTile(world), amount: 2 })
    tick(world)
    for (const human of listHumans(world)) expect(human.memory.places[id]).toBeUndefined()
  })
})

describe('a moved human', () => {
  it('keeps what it remembers, and others learn the new position only on sight', () => {
    const world = createWorld({ seed: 1, sim: newGameSim() })
    tick(world)
    const [a, b] = listHumans(world) as [Human, Human]
    const seenAt = { ...a.memory.humans[b.id]!.lastSeenPos }
    const tiles = [...b.memory.tiles]
    const origin = { ...b.memory.origin! }

    apply(world, { type: 'move_human', humanId: b.id, pos: farTile(world) })
    expect(b.memory.tiles).toEqual(tiles)
    expect(b.memory.origin).toEqual(origin)
    tick(world)
    expect(a.memory.humans[b.id]!.lastSeenPos).toEqual(seenAt)

    apply(world, { type: 'move_human', humanId: b.id, pos: nearTile(world, a.position) })
    const back = { ...b.position }
    tick(world)
    expect(distance(world.map, a.memory.humans[b.id]!.lastSeenPos, back)).toBeLessThanOrEqual(1)
  })

  it('does not leave an inviting human stuck', () => {
    const world = world1()
    const [a, b] = listHumans(world) as [Human, Human]
    b.position = { x: a.position.x + 1, y: a.position.y }
    doing(world, a, { kind: 'socialize', targetId: b.id, seeking: true, workTicks: 1 })
    apply(world, { type: 'move_human', humanId: b.id, pos: farTile(world) })
    const invitation = a.activity
    for (let i = 0; i <= world.config.social.answerTimeoutTicks; i++) tick(world)
    expect(a.activity).not.toBe(invitation)
  })

  it('frees its place in a full shelter when it was resting', () => {
    const world = world1()
    world.config.shelterCapacity = 1
    const shelter = listStructures(world)[0]!
    const [a, b] = listHumans(world) as [Human, Human]
    for (const human of [a, b]) {
      human.position = { ...shelter.pos }
      human.needs.energy = 10
      doing(world, human, { kind: 'rest', targetId: shelter.id })
    }
    act(world)
    expect(b.activity.kind).toBe('idle')

    apply(world, { type: 'move_human', humanId: a.id, pos: farTile(world) })
    doing(world, b, { kind: 'rest', targetId: shelter.id })
    act(world)
    expect(b.activity).toMatchObject({ kind: 'rest', targetId: shelter.id })
  })

  it('stops building and keeps its wood', () => {
    const world = world1()
    const human = listHumans(world)[0]!
    human.inventory.wood = world.config.actions.buildWoodCost
    doing(world, human, { kind: 'build', target: { ...human.position } })
    apply(world, { type: 'move_human', humanId: human.id, pos: farTile(world) })
    expect(human.activity.kind).toBe('idle')
    expect(human.inventory.wood).toBe(world.config.actions.buildWoodCost)
  })

  it.each(['hunt', 'share_food'] as const)('ends %s and the world goes on', (kind) => {
    const world = createWorld({ seed: 1, sim: newGameSim() })
    const [a, b] = listHumans(world) as [Human, Human]
    a.inventory.food = 1
    const targetId = kind === 'hunt' ? listAnimals(world)[0]!.id : b.id
    doing(world, a, { kind, targetId })
    apply(world, { type: 'move_human', humanId: a.id, pos: farTile(world) })
    expect(a.activity.kind).toBe('idle')
    expect(a.inventory.food).toBe(1)
    for (let i = 0; i < 20; i++) tick(world)
  })
})

/** The first site near the middle of the base where a shelter fits, as the action system judges it. */
function buildSite(world: WorldState): TilePos {
  const { map, config } = world
  const blocked = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 1)
  for (const resource of listResources(world)) {
    if (resource.kind === 'food') blocked.add(toIndex(map, resource.pos))
  }
  const region = baseRegion(world)
  const index = region.findIndex((reached, i) => {
    const pos = { x: i % map.width, y: Math.floor(i / map.width) }
    return reached && siteFits(map, map.tiles, blocked, { pos, size: config.shelterSize })
  })
  return { x: index % map.width, y: Math.floor(index / map.width) }
}

describe('a command in the way of an activity', () => {
  it.each([false, true])('a bush on the build site makes the build fail (%s)', (bush) => {
    const world = world1()
    const human = listHumans(world)[0]!
    const site = buildSite(world)
    human.position = { ...site }
    human.inventory.wood = world.config.actions.buildWoodCost
    doing(world, human, { kind: 'build', target: site })
    if (bush) apply(world, { type: 'place_food', pos: site, amount: 1 })
    act(world)
    expect(human.activity.kind).toBe(bush ? 'idle' : 'build')
    expect(human.memory.blockedSites ?? []).toEqual(bush ? [site] : [])
  })

  it('a bush emptied while being gathered ends in found_empty', () => {
    const world = world1()
    const human = listHumans(world)[0]!
    const bush = listResources(world).find((resource) => resource.kind === 'food')!
    human.position = { ...bush.pos }
    human.memory.places[bush.id] = { kind: 'food', pos: { ...bush.pos }, lastSeenTick: 0, lastKnownAmount: 3 }
    doing(world, human, { kind: 'gather', targetId: bush.id, target: { ...bush.pos } })
    apply(world, { type: 'set_food', resourceId: bush.id, amount: 0 })
    expect(act(world).map((event) => event.type)).toContain('human.found_empty')
    expect(human.activity.kind).toBe('idle')
  })
})

describe('position commands at the seam of a joined map (D-075)', () => {
  /** A New Game world (edges joined) and a row whose first and last tiles can both take a bush. */
  function seamWorld(): { world: WorldState; y: number } {
    const world = createWorld({ seed: 1, sim: newGameSim() })
    const { width, height } = world.map
    const free = (pos: TilePos) => validateCommand(world, { type: 'place_food', pos, amount: 1 }) === null
    for (let y = 0; y < height; y++) {
      if (free({ x: 0, y }) && free({ x: width - 1, y })) return { world, y }
    }
    throw new Error('no free row at the seam')
  }

  it('accepts the first and last column and rejects coordinates past them', () => {
    const { world, y } = seamWorld()
    const { width } = world.map
    expect(world.map.wrap).toBe(true)
    const humanId = listHumans(world)[0]!.id
    for (const x of [-1, width]) {
      expect(validateCommand(world, { type: 'place_food', pos: { x, y }, amount: 1 })).toBe('out_of_map')
      expect(validateCommand(world, { type: 'move_human', humanId, pos: { x, y } })).toBe('out_of_map')
    }
    expect(validateCommand(world, { type: 'move_human', humanId, pos: { x: 0, y } })).toBeNull()
    expect(validateCommand(world, { type: 'move_human', humanId, pos: { x: width - 1, y } })).toBeNull()
  })

  it('a human moved to the last column sees a bush placed in the first one, across the seam', () => {
    const { world, y } = seamWorld()
    const { width } = world.map
    tick(world)
    const human = listHumans(world)[0]!
    const id = `food-${world.nextId}`
    apply(world, { type: 'place_food', pos: { x: 0, y }, amount: 2 })
    apply(world, { type: 'move_human', humanId: human.id, pos: { x: width - 1, y } })
    expect(human.position).toEqual({ x: width - 1, y })
    expect(distance(world.map, human.position, { x: 0, y })).toBe(1)
    tick(world)
    expect(human.memory.places[id]).toMatchObject({ kind: 'food', pos: { x: 0, y }, lastKnownAmount: 2 })
  })
})
