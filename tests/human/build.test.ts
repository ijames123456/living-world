import { decideByUtility } from '../../src/simulation/ai/utility'
import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { buildAnchors, buildPlan, restPlan, withSharedSearch } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG, validateConfig, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Structure, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, homeShelter, type Memory } from '../../src/simulation/memory/memory'
import { listHumans, listStructures } from '../../src/simulation/selectors'
import { blockArea, buildSites, contains, siteFits } from '../../src/simulation/world/structures'

/** A map with hard edges, large enough for every position used here. */
const PLAIN = { width: 256, height: 256 }

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }

function worldWith(seed: number, change: (sim: SimConfig) => void = () => {}): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  change(sim)
  return createWorld({ seed, sim })
}

function firstShelter(world: WorldState): Structure {
  return listStructures(world)[0]!
}

/** Free sites beside the first shelter, as the world truly is. */
function trueSites(world: WorldState): TilePos[] {
  const { map, config } = world
  const blocked = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 1)
  for (const resource of Object.values(world.resources)) {
    if (resource.kind !== 'water') blocked.add(toIndex(map, resource.pos))
  }
  const shelter = firstShelter(world)
  const half = Math.floor(shelter.size / 2)
  return buildSites(map, {
    tiles: map.tiles,
    blocked,
    anchors: [{ x: shelter.pos.x + half, y: shelter.pos.y + half }],
    size: config.shelterSize,
    radius: config.ai.buildSiteRadius,
  })
}

/** Puts `human` on `site` with full needs, carrying `wood`, set to build there. */
function startBuilding(world: WorldState, human: Human, site: TilePos, wood: number): void {
  human.position = { ...site }
  human.needs = { ...FULL }
  human.inventory.wood = wood
  human.activity = { ...idle(world.tick), kind: 'build', target: { ...site } }
}

/** The first grass tile in map order more than 40 tiles from `from`. */
function farGrass(world: WorldState, from: TilePos): TilePos {
  const { map } = world
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const far = Math.max(Math.abs(x - from.x), Math.abs(y - from.y)) > 40
      if (far && map.tiles[toIndex(map, { x, y })] === 'grass') return { x, y }
    }
  }
  throw new Error('no far grass')
}

function run(world: WorldState, ticks: number): SimEvent[] {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events
}

describe('build sites (T-030b)', () => {
  it('lists only fitting sites, nearest the anchor first, then by y, then by x', () => {
    const world = createWorld({ seed: 3 })
    const sites = trueSites(world)
    expect(sites.length).toBeGreaterThan(0)
    const shelter = firstShelter(world)
    const anchor = { x: shelter.pos.x + 1, y: shelter.pos.y + 1 }
    const key = (pos: TilePos) => {
      const d = Math.max(Math.abs(pos.x + 1 - anchor.x), Math.abs(pos.y + 1 - anchor.y))
      return [d, pos.y, pos.x]
    }
    for (let i = 1; i < sites.length; i++) {
      const [a, b] = [key(sites[i - 1]!), key(sites[i]!)]
      const ordered = a[0]! < b[0]! || (a[0] === b[0] && (a[1]! < b[1]! || (a[1] === b[1] && a[2]! < b[2]!)))
      expect(ordered).toBe(true)
    }
    for (const pos of sites) {
      const area = { pos, size: world.config.shelterSize }
      // One tile clear of the shelter on every side.
      expect(contains({ pos: { x: shelter.pos.x - 1, y: shelter.pos.y - 1 }, size: shelter.size + 2 }, pos)).toBe(false)
      for (const resource of Object.values(world.resources)) {
        if (resource.kind !== 'water') expect(contains(area, resource.pos)).toBe(false)
      }
    }
    expect(trueSites(createWorld({ seed: 3 }))).toEqual(sites)
  })

  it('needs every tile known grass and unblocked', () => {
    const grid = { width: 10, height: 10 }
    const tiles = new Array<'grass' | null>(100).fill('grass')
    expect(siteFits(grid, tiles, new Set(), { pos: { x: 0, y: 0 }, size: 3 })).toBe(true)
    expect(siteFits(grid, tiles, new Set([toIndex(grid, { x: 2, y: 2 })]), { pos: { x: 0, y: 0 }, size: 3 })).toBe(false)
    tiles[toIndex(grid, { x: 1, y: 0 })] = null
    expect(siteFits(grid, tiles, new Set(), { pos: { x: 0, y: 0 }, size: 3 })).toBe(false)
    expect(siteFits(grid, tiles, new Set(), { pos: { x: 8, y: 8 }, size: 3 })).toBe(false)
  })
})

describe('building a shelter (T-030b)', () => {
  it('works buildWorkTicks, spends the wood, adds the shelter and remembers it', () => {
    const world = createWorld({ seed: 3 })
    const builder = listHumans(world)[0]!
    const site = trueSites(world)[0]!
    startBuilding(world, builder, site, 3)
    const events = run(world, DEFAULT_CONFIG.actions.buildWorkTicks - 1)
    expect(listStructures(world)).toHaveLength(1)
    expect(builder.activity.kind).toBe('build')
    events.push(...tick(world).events)
    const built = listStructures(world).find((s) => s.pos.x === site.x && s.pos.y === site.y)!
    expect(built).toMatchObject({ kind: 'shelter', size: DEFAULT_CONFIG.shelterSize, builderId: builder.id, level: 0 })
    // The starting shelter has no builder: it stays open to everyone (SHELTER_ACCESS.md R1).
    expect(listStructures(world).find((s) => s.id !== built.id)).toMatchObject({ builderId: null, level: 0 })
    expect(builder.inventory.wood).toBe(0)
    expect(builder.activity.kind).toBe('idle')
    expect(builder.memory.places[built.id]).toEqual({
      kind: 'shelter',
      pos: site,
      size: DEFAULT_CONFIG.shelterSize,
      lastSeenTick: world.tick,
    })
    const done = events.filter((e) => e.type === 'structure.built')
    expect(done).toEqual([
      { tick: world.tick, type: 'structure.built', actors: [builder.id], data: { structureId: built.id, pos: site } },
    ])
    // The builder does not discover its own shelter when it next sees it.
    const after = run(world, 1)
    expect(after.some((e) => e.type === 'human.discovered' && e.actors[0] === builder.id && e.data.what === 'shelter')).toBe(false)
  })

  it('others learn a new shelter by seeing it', () => {
    const world = createWorld({ seed: 3 })
    const [builder, other] = listHumans(world)
    const site = trueSites(world)[0]!
    startBuilding(world, builder!, site, 3)
    // The other human waits far away, so it does not see the shelter go up.
    other!.position = farGrass(world, site)
    other!.needs = { ...FULL }
    run(world, DEFAULT_CONFIG.actions.buildWorkTicks)
    const built = listStructures(world).find((s) => s.pos.x === site.x && s.pos.y === site.y)!
    expect(other!.memory.places[built.id]).toBeUndefined()
    other!.position = { ...site }
    const events = run(world, 1)
    expect(other!.memory.places[built.id]?.kind).toBe('shelter')
    expect(events.some((e) => e.type === 'human.discovered' && e.actors[0] === other!.id)).toBe(true)
  })

  it('refuses to build without the wood', () => {
    const world = createWorld({ seed: 3 })
    const builder = listHumans(world)[0]!
    startBuilding(world, builder, trueSites(world)[0]!, DEFAULT_CONFIG.actions.buildWoodCost - 1)
    run(world, DEFAULT_CONFIG.actions.buildWorkTicks)
    expect(listStructures(world)).toHaveLength(1)
    expect(builder.inventory.wood).toBe(DEFAULT_CONFIG.actions.buildWoodCost - 1)
    expect(builder.activity.kind).not.toBe('build')
  })

  it('refuses at maxShelters', () => {
    const world = worldWith(3, (sim) => {
      sim.maxShelters = 1
    })
    const builder = listHumans(world)[0]!
    startBuilding(world, builder, trueSites(world)[0]!, 3)
    run(world, DEFAULT_CONFIG.actions.buildWorkTicks)
    expect(listStructures(world)).toHaveLength(1)
    expect(builder.inventory.wood).toBe(3)
  })

  it('refuses a site that overlaps a shelter, touches it, or covers a bush or tree', () => {
    const world = createWorld({ seed: 3 })
    const shelter = firstShelter(world)
    const builder = listHumans(world)[0]!
    const touching = { x: shelter.pos.x + shelter.size, y: shelter.pos.y }
    for (const site of [shelter.pos, touching]) {
      startBuilding(world, builder, site, 3)
      run(world, DEFAULT_CONFIG.actions.buildWorkTicks)
      expect(listStructures(world)).toHaveLength(1)
    }
    // A tree tile (D-073): the site must be grass.
    const index = world.map.tiles.indexOf('tree')
    const tree = { x: index % world.map.width, y: Math.floor(index / world.map.width) }
    startBuilding(world, builder, tree, 3)
    run(world, DEFAULT_CONFIG.actions.buildWorkTicks)
    expect(listStructures(world)).toHaveLength(1)
  })
})

describe('shelter capacity (T-030b)', () => {
  /** Four tired humans standing in the first shelter, all set to rest in it. */
  function crowded(): { world: WorldState; humans: Human[]; shelter: Structure } {
    const world = worldWith(5, (sim) => {
      sim.humanCount = 4
    })
    const shelter = firstShelter(world)
    const humans = listHumans(world)
    humans.forEach((human, i) => {
      human.position = { x: shelter.pos.x + (i % 3), y: shelter.pos.y + Math.floor(i / 3) }
      human.needs = { ...FULL, energy: 50 }
      human.activity = { ...idle(0), kind: 'rest', target: { ...human.position }, targetId: shelter.id }
    })
    return { world, humans, shelter }
  }

  it('lets in shelterCapacity humans in id order and turns the next one away', () => {
    const { world, humans, shelter } = crowded()
    tick(world)
    for (const human of humans.slice(0, 3)) {
      expect(human.activity).toMatchObject({ kind: 'rest', targetId: shelter.id, workTicks: 1 })
      expect(human.memory.places[shelter.id]?.fullSeenTick).toBeUndefined()
    }
    const turned = humans[3]!
    expect(turned.activity.kind).toBe('idle')
    expect(turned.memory.places[shelter.id]?.fullSeenTick).toBe(world.tick)
  })

  it('a human turned away rests outside, at the outside rate, even inside the shelter', () => {
    const { world, humans, shelter } = crowded()
    tick(world)
    const turned = humans[3]!
    turned.activity = { ...idle(world.tick), kind: 'rest', target: { ...turned.position }, targetId: null }
    const before = turned.needs.energy
    tick(world)
    expect(turned.activity).toMatchObject({ kind: 'rest', targetId: null })
    const { restOutsidePerTick } = DEFAULT_CONFIG.actions
    expect(turned.needs.energy).toBeCloseTo(before - DEFAULT_CONFIG.needs.drainPerTick.energy + restOutsidePerTick)
    expect(turned.memory.places[shelter.id]?.fullSeenTick).toBe(world.tick)
  })

  it('seeing the shelter again keeps the memory that it was full', () => {
    const { world, humans, shelter } = crowded()
    tick(world)
    const seenFull = world.tick
    // Rested and just outside, so it does not try the shelter again but still sees it.
    const turned = humans[3]!
    turned.needs = { ...FULL }
    turned.position = { x: shelter.pos.x - 1, y: shelter.pos.y }
    run(world, 3)
    expect(turned.memory.places[shelter.id]?.lastSeenTick).toBeGreaterThan(seenFull)
    expect(turned.memory.places[shelter.id]?.fullSeenTick).toBe(seenFull)
  })

  it('in a long run no shelter ever holds more than shelterCapacity', () => {
    const world = worldWith(4, (sim) => {
      sim.humanCount = 12
    })
    for (let i = 0; i < 4000; i++) {
      tick(world)
      const inside = new Map<string, number>()
      for (const human of listHumans(world)) {
        const { kind, workTicks, targetId } = human.activity
        if (kind !== 'rest' || workTicks === 0 || targetId === null) continue
        inside.set(targetId, (inside.get(targetId) ?? 0) + 1)
        expect(contains(world.structures[targetId]!, human.position)).toBe(true)
      }
      for (const count of inside.values()) expect(count).toBeLessThanOrEqual(DEFAULT_CONFIG.shelterCapacity)
    }
  })
})

/** Known grass in rows 40 to 60, columns 0 to 40; a 3x3 shelter at (10, 48). */
function field(): Memory {
  const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
  const memory = createMemory(size.width * size.height)
  for (let y = 40; y <= 60; y++) {
    for (let x = 0; x <= 40; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
  }
  memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 10, y: 48 }, size: 3, lastSeenTick: 0 }
  return memory
}

function input(memory: Memory, energy: number, wood = 0, tick = 100): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { ...FULL, energy },
      position: { x: 5, y: 50 },
      inventory: { food: 0, wood },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], shelters: [], humans: [] },
    memory,
    config: DEFAULT_CONFIG,
    tick,
    rng: createRng(1),
  }
}

describe('planning to rest and build (T-030b)', () => {
  it('builds rather than explores only when patient enough (D-064)', () => {
    const choose = (patience: number) => {
      const memory = field()
      delete memory.places['shelter-1']
      const base = input(memory, 65, DEFAULT_CONFIG.actions.buildWoodCost)
      const personality = { ...base.self.personality, curiosity: 0, patience }
      return decideByUtility({ ...base, self: { ...base.self, personality } })?.kind
    }
    expect(choose(1)).toBe('build')
    expect(choose(0)).toBe('explore')
  })

  it('rests in the nearest shelter not believed full, else outside', () => {
    const memory = field()
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 20, y: 48 }, size: 3, lastSeenTick: 0 }
    expect(restPlan(input(memory, 50)).id).toBe('shelter-1')
    memory.places['shelter-1']!.fullSeenTick = 90
    expect(restPlan(input(memory, 50)).id).toBe('shelter-2')
    memory.places['shelter-2']!.fullSeenTick = 95
    const outside = restPlan(input(memory, 50))
    expect(outside).toEqual({ path: [{ x: 5, y: 50 }], id: null })
    // The memory of a full shelter fades after fullShelterRecheckTicks.
    expect(restPlan(input(memory, 50, 0, 90 + DEFAULT_CONFIG.ai.fullShelterRecheckTicks)).id).toBe('shelter-1')
  })

  it('wants to build only when tired and every near shelter turned it away', () => {
    const memory = field()
    expect(buildAnchors(input(memory, 50))).toBeNull()
    memory.places['shelter-1']!.fullSeenTick = 90
    expect(buildAnchors(input(memory, 50))).toEqual([{ x: 11, y: 49 }])
    expect(buildAnchors(input(memory, DEFAULT_CONFIG.ai.buildBelowEnergy))).toBeNull()
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 20, y: 48 }, size: 3, lastSeenTick: 0 }
    expect(buildAnchors(input(memory, 50))).toBeNull()
  })

  it('builds its first shelter beside its birthplace (D-066)', () => {
    const memory = field()
    delete memory.places['shelter-1']
    expect(buildAnchors(input(memory, 50))).toEqual([{ x: 5, y: 50 }])
    memory.origin = { x: 30, y: 45 }
    expect(buildAnchors(input(memory, 50))).toEqual([{ x: 30, y: 45 }])
  })

  it('builds where it stands when no site near its birthplace works (D-066)', () => {
    const memory = field()
    delete memory.places['shelter-1']
    // Never seen, so there is no site to plan there.
    memory.origin = { x: 200, y: 200 }
    const plan = buildPlan(input(memory, 50, 3), buildAnchors(input(memory, 50, 3))!)!
    expect(plan.kind).toBe('build')
    expect(Math.max(Math.abs(plan.target!.x - 5), Math.abs(plan.target!.y - 50))).toBeLessThanOrEqual(
      DEFAULT_CONFIG.ai.buildSiteRadius + 1,
    )
  })

  it('does not want to build once it knows maxShelters shelters', () => {
    const memory = field()
    for (let i = 2; i <= DEFAULT_CONFIG.maxShelters; i++) {
      memory.places[`shelter-${i}`] = { kind: 'shelter', pos: { x: 4 * i, y: 56 }, size: 3, lastSeenTick: 0, fullSeenTick: 90 }
    }
    memory.places['shelter-1']!.fullSeenTick = 90
    expect(buildAnchors(input(memory, 50))).toBeNull()
  })

  it('gathers wood first, then walks to the nearest free remembered site', () => {
    const memory = field()
    memory.places['shelter-1']!.fullSeenTick = 90
    memory.tiles[toIndex({ width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }, { x: 2, y: 50 })] = 'tree'
    const anchors = buildAnchors(input(memory, 50))!
    expect(buildPlan(input(memory, 50, 0), anchors)).toMatchObject({ kind: 'gather_wood', targetId: null })
    const plan = buildPlan(input(memory, 50, 3), anchors)!
    expect(plan.kind).toBe('build')
    const site = { pos: plan.target!, size: 3 }
    expect(contains(site, plan.path.at(-1)!)).toBe(true)
    // Clear of the shelter with a one-tile gap, and not on the tree.
    expect(contains(site, { x: 2, y: 50 })).toBe(false)
    for (let y = 47; y <= 51; y++) {
      for (let x = 9; x <= 13; x++) expect(contains(site, { x, y })).toBe(false)
    }
    expect(buildPlan(input(memory, 50, 3), anchors)).toEqual(plan)
  })
})

describe('building in a crowded world (T-030b)', () => {
  function crowdedRun(seed: number): { world: WorldState; events: SimEvent[] } {
    const world = worldWith(seed, (sim) => {
      sim.humanCount = 30
    })
    // Seed 2 with 30 humans finishes its first new shelter at tick 338.
    return { world, events: run(world, 800) }
  }

  it('the same seed gives the same shelters, and never more than maxShelters, none overlapping', { timeout: 120_000 }, () => {
    const a = crowdedRun(2)
    const b = crowdedRun(2)
    expect(b.world).toEqual(a.world)
    expect(b.events).toEqual(a.events)
    const structures = listStructures(a.world)
    expect(a.events.filter((e) => e.type === 'structure.built')).toHaveLength(structures.length - 1)
    expect(structures.length).toBeGreaterThan(1)
    expect(structures.length).toBeLessThanOrEqual(DEFAULT_CONFIG.maxShelters)
    const { map } = a.world
    const covered = new Set<number>()
    for (const structure of structures) {
      for (let y = structure.pos.y; y < structure.pos.y + structure.size; y++) {
        for (let x = structure.pos.x; x < structure.pos.x + structure.size; x++) {
          const index = toIndex(map, { x, y })
          expect(covered.has(index)).toBe(false)
          expect(map.tiles[index]).toBe('grass')
          covered.add(index)
        }
      }
    }
    for (const resource of Object.values(a.world.resources)) {
      if (resource.kind !== 'water') expect(covered.has(toIndex(map, resource.pos))).toBe(false)
    }
  })
})

describe('a failed build is remembered (T-030b review)', () => {
  it('records the failure and the site when the world is already at maxShelters', () => {
    const world = worldWith(3)
    const site = trueSites(world)[0]!
    const base = firstShelter(world)
    // Four unseen shelters far away: the world is full but the human knows only one.
    for (let i = 1; i <= DEFAULT_CONFIG.maxShelters - 1; i++) {
      const id = `shelter-far-${i}`
      world.structures[id] = { id, kind: 'shelter', pos: { x: 0, y: 4 * i }, size: base.size, builderId: null, level: 0 }
    }
    const human = listHumans(world)[0]!
    startBuilding(world, human, site, DEFAULT_CONFIG.actions.buildWoodCost)
    tick(world)
    expect(human.activity.kind).not.toBe('build')
    expect(human.inventory.wood).toBe(DEFAULT_CONFIG.actions.buildWoodCost)
    expect(human.memory.buildFailedTick).toBeDefined()
    expect(human.memory.blockedSites).toEqual([site])
    expect(Object.keys(world.structures)).toHaveLength(DEFAULT_CONFIG.maxShelters)
  })

  it('does not plan to build before buildRetryTicks, then may try again', () => {
    const memory = field()
    memory.places['shelter-1']!.fullSeenTick = 90
    memory.buildFailedTick = 95
    const { buildRetryTicks } = DEFAULT_CONFIG.ai
    expect(buildAnchors(input(memory, 50, 3, 100))).toBeNull()
    expect(buildAnchors(input(memory, 50, 3, 95 + buildRetryTicks - 1))).toBeNull()
    // The full-shelter memory has faded by then too, so refresh it.
    memory.places['shelter-1']!.fullSeenTick = 95 + buildRetryTicks - 5
    expect(buildAnchors(input(memory, 50, 3, 95 + buildRetryTicks))).toEqual([{ x: 11, y: 49 }])
  })

  it('does not choose a site where a build failed', () => {
    const memory = field()
    memory.places['shelter-1']!.fullSeenTick = 90
    const anchors = buildAnchors(input(memory, 50))!
    const first = buildPlan(input(memory, 50, 3), anchors)!.target!
    memory.blockedSites = [first]
    const second = buildPlan(input(memory, 50, 3), anchors)!.target!
    expect(second).not.toEqual(first)
  })

  it('an old memory without the fields behaves as before', () => {
    const memory = field()
    memory.places['shelter-1']!.fullSeenTick = 90
    expect(memory.buildFailedTick).toBeUndefined()
    expect(buildAnchors(input(memory, 50))).toEqual([{ x: 11, y: 49 }])
  })
})

describe('config validation (T-030b review)', () => {
  it('rejects a wood inventory smaller than the cost of a shelter', () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.actions.woodInventoryCapacity = config.actions.buildWoodCost - 1
    expect(() => validateConfig(config)).toThrow(/woodInventoryCapacity/)
    expect(() => createWorld({ seed: 1, sim: config })).toThrow(/buildWoodCost/)
    expect(() => validateConfig(DEFAULT_CONFIG)).not.toThrow()
  })

  it('rejects a startingShelter that is not a boolean (T-030c review)', () => {
    for (const bad of ['no', 0, null]) {
      const config = structuredClone(DEFAULT_CONFIG) as unknown as Record<string, unknown>
      config.startingShelter = bad
      expect(() => validateConfig(config as unknown as SimConfig)).toThrow(/startingShelter/)
      expect(() => createWorld({ seed: 1, sim: config as unknown as SimConfig })).toThrow(/startingShelter/)
    }
    expect(() => validateConfig({ ...DEFAULT_CONFIG, startingShelter: false })).not.toThrow()
    expect(() => validateConfig({ ...DEFAULT_CONFIG, startingShelter: true })).not.toThrow()
  })
})

describe('building with no shelter known (T-030c)', () => {
  /** `field()` without its shelter. */
  function bare(): Memory {
    const memory = field()
    delete memory.places['shelter-1']
    return memory
  }

  it('a tired human that knows no shelter builds beside where it stands', () => {
    const memory = bare()
    expect(buildAnchors(input(memory, 50))).toEqual([{ x: 5, y: 50 }])
    expect(buildAnchors(input(memory, DEFAULT_CONFIG.ai.buildBelowEnergy))).toBeNull()
    memory.buildFailedTick = 90
    expect(buildAnchors(input(memory, 50))).toBeNull()
  })

  it('gathers wood first, then builds on a remembered site near its position', () => {
    const memory = bare()
    memory.tiles[toIndex({ width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }, { x: 2, y: 50 })] = 'tree'
    const anchors = buildAnchors(input(memory, 50))!
    expect(buildPlan(input(memory, 50, 0), anchors)).toMatchObject({ kind: 'gather_wood', targetId: null })
    const plan = buildPlan(input(memory, 50, 3), anchors)!
    expect(plan.kind).toBe('build')
    const centre = { x: plan.target!.x + 1, y: plan.target!.y + 1 }
    expect(Math.max(Math.abs(centre.x - 5), Math.abs(centre.y - 50))).toBeLessThanOrEqual(DEFAULT_CONFIG.ai.buildSiteRadius)
    expect(contains({ pos: plan.target!, size: 3 }, { x: 2, y: 50 })).toBe(false)
  })

  it('picks the same site with the shared search as without it', () => {
    const memory = bare()
    // A ring of rock round (14..20, 46..54): the nearest sites lie inside it and cannot be
    // reached, so the search must skip them.
    const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
    for (let y = 46; y <= 54; y++) {
      for (let x = 14; x <= 20; x++) {
        if (x === 14 || x === 20 || y === 46 || y === 54) memory.tiles[toIndex(size, { x, y })] = 'rock'
      }
    }
    const anchors = [{ x: 17, y: 50 }]
    const plain = buildPlan(input(memory, 50, 3), anchors)
    const one = input(memory, 50, 3)
    const shared = withSharedSearch(one, () => buildPlan(one, anchors))
    expect(plain).not.toBeNull()
    expect(plain!.target!.x < 13 || plain!.target!.x > 20 || plain!.target!.y < 46 || plain!.target!.y > 54).toBe(true)
    expect(shared).toEqual(plain)
  })
})

describe('unreachable sites do not hide reachable ones (T-030c review)', () => {
  it('builds outside a walled pocket that holds more than 20 nearer sites', () => {
    const memory = field()
    delete memory.places['shelter-1']
    const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
    // A rock ring with a 7x7 inside: 25 sites, all nearer the anchor than any outside it.
    for (let y = 46; y <= 54; y++) {
      for (let x = 13; x <= 21; x++) {
        if (x === 13 || x === 21 || y === 46 || y === 54) memory.tiles[toIndex(size, { x, y })] = 'rock'
      }
    }
    const anchors = [{ x: 17, y: 50 }]
    const plain = buildPlan(input(memory, 50, 3), anchors)
    const one = input(memory, 50, 3)
    expect(withSharedSearch(one, () => buildPlan(one, anchors))).toEqual(plain)
    expect(plain?.kind).toBe('build')
    const { x, y } = plain!.target!
    expect(x + 2 < 13 || x > 21 || y + 2 < 46 || y > 54).toBe(true)
  })
})

describe('home shelter (T-030c)', () => {
  it('is the nearest known shelter, ties to the smaller id, whatever the order learned', () => {
    const memory = createMemory(16)
    memory.places['shelter-9'] = { kind: 'shelter', pos: { x: 40, y: 40 }, size: 3, lastSeenTick: 0 }
    memory.places['shelter-12'] = { kind: 'shelter', pos: { x: 10, y: 10 }, size: 3, lastSeenTick: 0 }
    memory.places['shelter-3'] = { kind: 'shelter', pos: { x: 10, y: 30 }, size: 3, lastSeenTick: 0 }
    expect(homeShelter(memory, PLAIN, { x: 11, y: 12 })).toBe(memory.places['shelter-12'])
    // (11, 21) is 10 tiles from both centres (11, 11) and (11, 31): the smaller id wins.
    expect(homeShelter(memory, PLAIN, { x: 11, y: 21 })).toBe(memory.places['shelter-12'])
    const reversed = createMemory(16)
    for (const id of ['shelter-3', 'shelter-12', 'shelter-9']) reversed.places[id] = memory.places[id]!
    expect(homeShelter(reversed, PLAIN, { x: 11, y: 21 })).toBe(memory.places['shelter-12'])
    expect(homeShelter(createMemory(16), PLAIN, { x: 0, y: 0 })).toBeNull()
  })
})
