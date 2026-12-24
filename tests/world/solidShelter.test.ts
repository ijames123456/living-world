import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type GridSize, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { buildPlan, restPlan } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG, hasSolidShelters, validateConfig, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Structure, Tile, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { move } from '../../src/simulation/human/movement'
import { createMemory, homeArea, type Memory } from '../../src/simulation/memory/memory'
import { listAnimals, listHumans, listStructures } from '../../src/simulation/selectors'
import { entryOf, footprintOf, ringFits, ringOf } from '../../src/simulation/world/shelters'
import { blockArea, buildSites, contains } from '../../src/simulation/world/structures'

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }

function solidWorld(seed: number, change: (sim: SimConfig) => void = () => {}): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.solidShelters = true
  change(sim)
  return createWorld({ seed, sim })
}

/** A New Game world (joined edges, no starting shelter, deer) with solid shelters on. */
function solidNewGame(seed: number, humanCount: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  sim.solidShelters = true
  return createWorld({ seed, sim })
}

function shelterOf(world: WorldState): Structure {
  return listStructures(world)[0]!
}

function entry(world: WorldState, structure: Structure): TilePos {
  return entryOf(world.map, structure)!
}

function same(a: TilePos, b: TilePos): boolean {
  return a.x === b.x && a.y === b.y
}

/** Puts `human` on `pos`, set to rest there with the energy given. */
function restAt(world: WorldState, human: Human, pos: TilePos, energy: number, targetId: string | null): void {
  human.position = { ...pos }
  human.needs = { ...FULL, energy }
  human.activity = { ...idle(world.tick), kind: 'rest', target: { ...pos }, targetId }
}

function run(world: WorldState, ticks: number, each: () => void = () => {}): SimEvent[] {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) {
    events.push(...tick(world).events)
    each()
  }
  return events
}

/** Throws if any human or deer stands on a shelter, or a shelter is not solid on the map. */
function expectNoneOnShelters(world: WorldState): void {
  const { map } = world
  for (const structure of listStructures(world)) {
    for (const index of footprintOf(map, structure)) expect(map.tiles[index]).toBe('structure')
  }
  for (const human of listHumans(world)) expect(map.tiles[toIndex(map, human.position)]).not.toBe('structure')
  for (const animal of listAnimals(world)) expect(map.tiles[toIndex(map, animal.pos)]).not.toBe('structure')
}

/** Every human resting in a shelter stands on that shelter's entry tile. */
function expectInsideOnEntry(world: WorldState): void {
  for (const human of listHumans(world)) {
    const { kind, workTicks, targetId } = human.activity
    if (kind !== 'rest' || workTicks === 0 || targetId === null) continue
    expect(same(human.position, entry(world, world.structures[targetId]!))).toBe(true)
  }
}

describe('solidShelters flag (D-080)', () => {
  it('is off by default, on in New Game, and rejects a value that is not a boolean', () => {
    expect(DEFAULT_CONFIG.solidShelters).toBeUndefined()
    expect(hasSolidShelters(DEFAULT_CONFIG)).toBe(false)
    expect(toSimConfig(normalizeOptions({ seed: 1 })).solidShelters).toBe(true)
    const bad = { ...DEFAULT_CONFIG, solidShelters: 'yes' } as unknown as SimConfig
    expect(() => validateConfig(bad)).toThrow(/solidShelters must be a boolean/)
  })

  it('off leaves the world without structure tiles; on changes only the shelter tiles', () => {
    const off = createWorld({ seed: 3 })
    const on = solidWorld(3)
    expect(off.map.tiles).not.toContain('structure')
    const footprint = new Set(footprintOf(on.map, shelterOf(on)))
    expect(footprint.size).toBe(9)
    on.map.tiles.forEach((tile, index) => {
      expect(tile).toBe(footprint.has(index) ? 'structure' : off.map.tiles[index])
    })
    expect(on.map.tiles[toIndex(on.map, entry(on, shelterOf(on)))]).toBe('grass')
    expect(on.humans).toEqual(off.humans)
  })
})

describe('entering a solid shelter (D-080)', () => {
  it('lets a human in only from the entry tile, where it stays while inside', () => {
    const world = solidWorld(1)
    const shelter = shelterOf(world)
    const [atDoor, beside] = listHumans(world)
    const door = entry(world, shelter)
    restAt(world, atDoor!, door, 30, shelter.id)
    restAt(world, beside!, { x: door.x - 1, y: door.y }, 30, shelter.id)
    tick(world)
    expect(atDoor!.activity.targetId).toBe(shelter.id)
    expect(atDoor!.position).toEqual(door)
    expect(beside!.activity.targetId).toBeNull()
    run(world, 5)
    expect(atDoor!.activity.kind).toBe('rest')
    expect(atDoor!.position).toEqual(door)
  })

  it('takes shelterCapacity humans; the next one is turned away as before (D-062)', () => {
    const world = solidWorld(1, (sim) => {
      sim.humanCount = 5
    })
    const shelter = shelterOf(world)
    const door = entry(world, shelter)
    const humans = listHumans(world)
    for (const human of humans) restAt(world, human, door, 40, shelter.id)
    tick(world)
    const inside = humans.filter((h) => h.activity.kind === 'rest' && h.activity.targetId === shelter.id)
    expect(inside.map((h) => h.id)).toEqual(humans.slice(0, DEFAULT_CONFIG.shelterCapacity).map((h) => h.id))
    const turnedAway = humans[DEFAULT_CONFIG.shelterCapacity]!
    expect(turnedAway.activity.kind).toBe('idle')
    expect(turnedAway.memory.places[shelter.id]?.fullSeenTick).toBe(world.tick)
  })

  it('plans a rest that ends on the entry tile', () => {
    const world = solidWorld(1)
    const shelter = shelterOf(world)
    run(world, 2)
    const human = listHumans(world)[0]!
    const plan = restPlan(decisionInput(world, human))
    expect(plan.id).toBe(shelter.id)
    expect(plan.path.at(-1)).toEqual(entry(world, shelter))
  })
})

function decisionInput(world: WorldState, human: Human): DecisionInput {
  return {
    self: human,
    percepts: { tiles: [], food: [], shelters: [], humans: [] },
    memory: human.memory,
    config: world.config,
    tick: world.tick,
    rng: createRng(1),
  }
}

describe('walking into a wall (D-080)', () => {
  it('stops a path that runs into a structure tile and goes idle', () => {
    const world = solidWorld(1)
    const shelter = shelterOf(world)
    const human = listHumans(world)[0]!
    const left = { x: shelter.pos.x - 1, y: shelter.pos.y + 1 }
    human.position = { x: left.x - 1, y: left.y }
    human.activity = {
      ...idle(0),
      kind: 'explore',
      target: { x: shelter.pos.x + 1, y: left.y },
      path: [left, { x: shelter.pos.x, y: left.y }, { x: shelter.pos.x + 1, y: left.y }],
    }
    move(human, 3, { map: world.map, tick: 7 })
    expect(human.position).toEqual(left)
    expect(human.activity).toEqual(idle(7))
  })

  it('walks the same path when no walls are given', () => {
    const human = listHumans(createWorld({ seed: 1 }))[0]!
    const path = [
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ]
    human.activity = { ...idle(0), kind: 'explore', target: path[1]!, path: [...path] }
    move(human, 2)
    expect(human.position).toEqual(path[1])
  })
})

describe('build ring rule (D-080)', () => {
  const GRID: GridSize = { width: 12, height: 12 }
  const grass = (): Tile[] => new Array<Tile>(144).fill('grass')
  const site = { pos: { x: 4, y: 4 }, size: 3 }
  const none = new Set<number>()

  it('needs the whole ring grass and on the map', () => {
    expect(ringOf(GRID, site)).toHaveLength(16)
    expect(ringFits(GRID, grass(), none, site)).toBe(true)
    const tiles = grass()
    tiles[toIndex(GRID, { x: 7, y: 3 })] = 'tree'
    expect(ringFits(GRID, tiles, none, site)).toBe(false)
    const unknown: (Tile | null)[] = grass()
    unknown[toIndex(GRID, { x: 3, y: 5 })] = null
    expect(ringFits(GRID, unknown, none, site)).toBe(false)
    expect(ringFits(GRID, grass(), none, { pos: { x: 0, y: 4 }, size: 3 })).toBe(false)
    expect(ringFits(GRID, grass(), none, { pos: { x: 4, y: 9 }, size: 3 })).toBe(false)
  })

  it('folds the ring across joined edges', () => {
    const joined = { ...GRID, wrap: true }
    expect(ringFits(joined, grass(), none, { pos: { x: 0, y: 9 }, size: 3 })).toBe(true)
    expect(entryOf(joined, { pos: { x: 0, y: 9 }, size: 3 })).toEqual({ x: 1, y: 0 })
  })

  it('allows a bush on the ring but not on the entry tile', () => {
    expect(ringFits(GRID, grass(), new Set([toIndex(GRID, { x: 3, y: 7 })]), site)).toBe(true)
    expect(ringFits(GRID, grass(), new Set([toIndex(GRID, { x: 5, y: 7 })]), site)).toBe(false)
  })
})

/** A true site beside the first shelter that passes the ring rule. */
function solidSite(world: WorldState): TilePos {
  const { map, config } = world
  const blocked = new Set<number>()
  const bushes = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 1)
  for (const resource of Object.values(world.resources)) {
    if (resource.kind === 'water') continue
    blocked.add(toIndex(map, resource.pos))
    bushes.add(toIndex(map, resource.pos))
  }
  const shelter = shelterOf(world)
  const sites = buildSites(map, {
    tiles: map.tiles,
    blocked,
    anchors: [{ x: shelter.pos.x + 1, y: shelter.pos.y + 1 }],
    size: config.shelterSize,
    radius: config.ai.buildSiteRadius,
    fits: (area) => ringFits(map, map.tiles, bushes, area),
  })
  return sites[0]!
}

function startBuilding(world: WorldState, human: Human, at: TilePos, site: TilePos): void {
  human.position = { ...at }
  human.needs = { ...FULL }
  human.inventory.wood = world.config.actions.buildWoodCost
  human.activity = { ...idle(world.tick), kind: 'build', target: { ...site } }
}

describe('building a solid shelter (D-080)', () => {
  it('fails when the builder stands on the site instead of the entry tile', () => {
    const world = solidWorld(3)
    const site = solidSite(world)
    const builder = listHumans(world)[0]!
    startBuilding(world, builder, site, site)
    tick(world)
    expect(builder.activity.kind).toBe('idle')
    expect(builder.memory.blockedSites).toEqual([site])
  })

  it('builds from the entry tile, makes it solid and moves everyone off it', () => {
    const world = solidWorld(3, (sim) => {
      sim.humanCount = 4
      sim.animals.enabled = true
    })
    const site = solidSite(world)
    const area = { pos: site, size: world.config.shelterSize }
    const door = entryOf(world.map, area)!
    const [builder, walker, sitter, sitter2] = listHumans(world)
    startBuilding(world, builder!, door, site)
    const deer = listAnimals(world)[0]!
    // A wolf too; without `config.wolves` it does not move on its own.
    const wolf = { id: 'wolf-1', pos: { x: site.x + 1, y: site.y }, satedUntil: 0 }
    world.wolves = { [wolf.id]: wolf }
    const events = run(world, world.config.actions.buildWorkTicks - 1, () => {
      // Others stand on the site until the last tick.
      walker!.position = { x: site.x + 1, y: site.y + 1 }
      walker!.needs = { ...FULL }
      walker!.activity = {
        ...idle(world.tick),
        kind: 'explore',
        target: { x: site.x + 1, y: site.y + 10 },
        path: [{ x: site.x + 1, y: site.y + 2 }, { x: site.x + 1, y: site.y + 3 }],
        moveProgress: -100,
      }
      restAt(world, sitter!, { x: site.x, y: site.y }, 50, null)
      sitter!.activity.workTicks = 1
      restAt(world, sitter2!, { x: site.x, y: site.y }, 50, null)
      sitter2!.activity.workTicks = 1
      deer.pos = { x: site.x + 2, y: site.y + 2 }
    })
    events.push(...tick(world).events)
    expect(events.filter((e) => e.type === 'structure.built')).toHaveLength(1)
    const built = listStructures(world).find((s) => same(s.pos, site))!
    expect(built).toBeDefined()
    expectNoneOnShelters(world)
    const ring = ringOf(world.map, built).filter((t): t is TilePos => t !== null)
    for (const moved of [walker!, sitter!, sitter2!]) {
      expect(ring.some((t) => same(t, moved.position))).toBe(true)
      expect(same(moved.position, door)).toBe(false)
    }
    expect(same(sitter!.position, sitter2!.position)).toBe(false)
    expect(walker!.activity.kind).toBe('idle')
    expect(sitter!.activity.kind).toBe('rest')
    expect(ring.some((t) => same(t, deer.pos))).toBe(true)
    expect(ring.some((t) => same(t, wolf.pos))).toBe(true)
    expect(same(wolf.pos, door)).toBe(false)
    for (const other of [walker!.position, sitter!.position, sitter2!.position, deer.pos]) {
      expect(same(wolf.pos, other)).toBe(false)
    }
    for (const index of footprintOf(world.map, built)) expect(builder!.memory.tiles[index]).toBe('structure')
  })

  it('plans a build that ends on the entry tile, and still builds where it stands (D-066)', () => {
    const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
    const memory = createMemory(size.width * size.height)
    // Known grass in rows 40 to 46 only, so a site's top row is 41 to 43.
    for (let y = 40; y <= 46; y++) {
      for (let x = 0; x <= 20; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
    }
    memory.origin = { x: 10, y: 42 }
    const config = { ...DEFAULT_CONFIG, solidShelters: true }
    const input = (position: TilePos): DecisionInput => ({
      self: {
        id: 'human-1',
        personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
        needs: { ...FULL, energy: 50 },
        position,
        inventory: { food: 0, wood: 3 },
        status: { critical: [], speedMultiplier: 1 },
        activity: idle(0),
      },
      percepts: { tiles: [], food: [], shelters: [], humans: [] },
      memory,
      config,
      tick: 100,
      rng: createRng(1),
    })
    const plan = buildPlan(input({ x: 10, y: 42 }), [{ x: 10, y: 42 }])!
    expect(plan.kind).toBe('build')
    const area = { pos: plan.target!, size: 3 }
    expect(area.pos.y).toBeGreaterThanOrEqual(41)
    expect(area.pos.y).toBeLessThanOrEqual(43)
    expect(plan.path.at(-1)).toEqual(entryOf(size, area))
    expect(contains(area, plan.path.at(-1)!)).toBe(false)
    // A birthplace never seen gives no site there, so the human builds near where it stands.
    memory.origin = { x: 200, y: 200 }
    const here = buildPlan(input({ x: 5, y: 43 }), [{ ...memory.origin }])!
    expect(here.kind).toBe('build')
    expect(here.path.at(-1)).toEqual(entryOf(size, { pos: here.target!, size: 3 }))
  })
})

describe('a birthplace under a shelter (D-066, D-080)', () => {
  it('uses the nearest remembered grass, ties to the first in map order', () => {
    const size = { width: 16, height: 16 }
    const memory: Memory = createMemory(256)
    memory.origin = { x: 5, y: 5 }
    expect(homeArea(memory, size, { x: 0, y: 0 })).toEqual({ pos: { x: 5, y: 5 }, size: 1 })
    for (let y = 4; y <= 6; y++) {
      for (let x = 4; x <= 6; x++) memory.tiles[toIndex(size, { x, y })] = 'structure'
    }
    memory.tiles[toIndex(size, { x: 3, y: 9 })] = 'grass'
    memory.tiles[toIndex(size, { x: 7, y: 5 })] = 'grass'
    memory.tiles[toIndex(size, { x: 5, y: 3 })] = 'grass'
    expect(homeArea(memory, size, { x: 0, y: 0 })).toEqual({ pos: { x: 5, y: 3 }, size: 1 })
    memory.tiles[toIndex(size, { x: 5, y: 3 })] = null
    expect(homeArea(memory, size, { x: 0, y: 0 })).toEqual({ pos: { x: 7, y: 5 }, size: 1 })
  })
})

describe('a long run with solid shelters (D-080)', () => {
  function crowdedRun(seed: number): { world: WorldState; events: SimEvent[] } {
    // Seed 9 with 30 humans and no deer finishes its first new shelter at tick 555 (seed 2 did
    // at tick 911 until humans inside were hidden, P2b; most seeds build none by tick 1000).
    const world = solidWorld(seed, (sim) => {
      sim.humanCount = 30
    })
    const events = run(world, 1000, () => {
      expectNoneOnShelters(world)
      expectInsideOnEntry(world)
    })
    return { world, events }
  }

  it('never puts a human or deer on a shelter and the same seed gives the same result', { timeout: 180_000 }, () => {
    const a = crowdedRun(9)
    expect(listStructures(a.world).length).toBeGreaterThan(1)
    expect(a.events.some((e) => e.type === 'human.rested' && e.data.sheltered)).toBe(true)
    const b = crowdedRun(9)
    expect(b.world).toEqual(a.world)
    expect(b.events).toEqual(a.events)
  })

  it('holds on a joined map with no starting shelter, deer included', { timeout: 180_000 }, () => {
    const world = solidNewGame(5, 12)
    expect(world.map.wrap).toBe(true)
    const events = run(world, 3000, () => {
      expectNoneOnShelters(world)
      expectInsideOnEntry(world)
    })
    expect(events.some((e) => e.type === 'structure.built')).toBe(true)
  })
})
