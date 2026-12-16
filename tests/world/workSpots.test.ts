import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import { neighbors4, toIndex, toPos, type GridSize, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { approachRoute } from '../../src/simulation/ai/social'
import { bushRoute, waterRoute } from '../../src/simulation/ai/targets'
import { validateCommand } from '../../src/simulation/engine/commands'
import { DEFAULT_CONFIG, hasExclusiveSpots, validateConfig, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Structure, WorldState } from '../../src/simulation/engine/types'
import { idle, type Activity } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import { perceive, type SeenHuman } from '../../src/simulation/perception/perceive'
import { listHumans, listResources, listStructures } from '../../src/simulation/selectors'
import { entryOf, stampShelter } from '../../src/simulation/world/shelters'
import { holdsSpot } from '../../src/simulation/world/workSpots'

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }

function world(change: (sim: SimConfig) => void = () => {}, seed = 1): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.exclusiveSpots = true
  sim.humanCount = 6
  change(sim)
  return createWorld({ seed, sim })
}

function same(a: TilePos, b: TilePos): boolean {
  return a.x === b.x && a.y === b.y
}

/** Parks every human far apart and idle, with full needs, so only the ones a test sets act. */
function park(w: WorldState): Human[] {
  const humans = listHumans(w)
  humans.forEach((human, i) => {
    human.needs = { ...FULL }
    human.activity = idle(w.tick)
    human.position = { x: 2 + i * 3, y: 2 }
  })
  return humans
}

function set(human: Human, pos: TilePos, activity: Partial<Activity>, startedTick = 0): void {
  human.position = { ...pos }
  human.activity = { ...idle(startedTick), target: { ...pos }, ...activity }
}

/** A grass tile away from shelters whose four neighbours are grass with no bush. */
function openTile(w: WorldState, skip = 0): TilePos {
  const { map } = w
  const bushes = new Set(listResources(w).map((r) => toIndex(map, r.pos)))
  let found = 0
  for (let index = 0; index < map.tiles.length; index++) {
    const pos = toPos(map, index)
    if (pos.x < 20 || pos.y < 20 || pos.x > map.width - 20 || pos.y > map.height - 20) continue
    const near = [pos, ...neighbors4(map, pos)]
    if (near.some((p) => map.tiles[toIndex(map, p)] !== 'grass' || bushes.has(toIndex(map, p)))) continue
    if (listStructures(w).some((s) => Math.abs(s.pos.x - pos.x) < 8 && Math.abs(s.pos.y - pos.y) < 8)) continue
    if (found++ === skip) return pos
  }
  throw new Error('no open tile')
}

/** The top-left of a 3x3 shelter site near the map centre whose 5x5 block is grass with no bush. */
function openBlock(w: WorldState): TilePos {
  const { map } = w
  const bushes = new Set(listResources(w).map((r) => toIndex(map, r.pos)))
  const centre = Math.floor(map.width / 2)
  for (let r = 3; r < 40; r++) {
    for (let y = centre - r; y <= centre + r; y++) {
      for (let x = centre - r; x <= centre + r; x++) {
        let ok = true
        for (let dy = -1; dy <= 3 && ok; dy++) {
          for (let dx = -1; dx <= 3 && ok; dx++) {
            const index = toIndex(map, { x: x + dx, y: y + dy })
            ok = map.tiles[index] === 'grass' && !bushes.has(index)
          }
        }
        if (ok) return { x, y }
      }
    }
  }
  throw new Error('no open block')
}

function step(w: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  w.tick += 1
  actionSystem(w, events)
  return events
}

/** A bush with food and a grass neighbour, remembered by `humans`. */
function bushFor(w: WorldState, humans: Human[]): { id: string; pos: TilePos; beside: TilePos } {
  for (const bush of listResources(w)) {
    if (bush.kind !== 'food') continue
    const beside = neighbors4(w.map, bush.pos).find((p) => w.map.tiles[toIndex(w.map, p)] === 'grass')
    if (!beside) continue
    bush.amount = bush.capacity
    for (const human of humans) {
      human.memory.places[bush.id] = { kind: 'food', pos: { ...bush.pos }, lastKnownAmount: bush.amount, lastSeenTick: 0 }
    }
    return { id: bush.id, pos: bush.pos, beside }
  }
  throw new Error('no bush')
}

describe('exclusiveSpots flag (D-080, T-042 P5)', () => {
  it('is off in DEFAULT_CONFIG, on in New Game, and must be a boolean', () => {
    expect(DEFAULT_CONFIG.exclusiveSpots).toBeUndefined()
    expect(hasExclusiveSpots(DEFAULT_CONFIG)).toBe(false)
    expect(toSimConfig(normalizeOptions({ seed: 1 })).exclusiveSpots).toBe(true)
    const bad = { ...DEFAULT_CONFIG, exclusiveSpots: 'yes' } as unknown as SimConfig
    expect(() => validateConfig(bad)).toThrow(/exclusiveSpots must be a boolean/)
  })

  it('false runs exactly like absent', () => {
    const a = createWorld({ seed: 3, sim: structuredClone(DEFAULT_CONFIG) })
    const b = createWorld({ seed: 3, sim: { ...structuredClone(DEFAULT_CONFIG), exclusiveSpots: false } })
    for (let i = 0; i < 300; i++) expect(tick(b).events).toEqual(tick(a).events)
    expect(b.humans).toEqual(a.humans)
  })
})

describe('who holds a tile', () => {
  it('a human working with an empty path; a rest only once under way outside a shelter', () => {
    const at = { x: 0, y: 0 }
    const holds = (activity: Partial<Activity>) => holdsSpot({ activity: { ...idle(0), target: at, ...activity } })
    for (const kind of ['drink', 'gather', 'gather_wood', 'eat', 'socialize', 'converse', 'share_food', 'hunt', 'build'] as const) {
      expect(holds({ kind })).toBe(true)
      expect(holds({ kind, path: [at] })).toBe(false)
    }
    expect(holds({ kind: 'idle' })).toBe(false)
    expect(holds({ kind: 'explore' })).toBe(false)
    expect(holds({ kind: 'rest', workTicks: 0, targetId: null })).toBe(false)
    expect(holds({ kind: 'rest', workTicks: 3, targetId: null })).toBe(true)
    expect(holds({ kind: 'rest', workTicks: 3, targetId: 'shelter-1' })).toBe(false)
  })
})

describe('walkers and workers', () => {
  it('a walker does not take its last step onto a held tile; with the flag off it does', () => {
    for (const on of [true, false]) {
      const w = world((sim) => {
        sim.exclusiveSpots = on
      })
      const [a, b] = park(w)
      const bush = bushFor(w, [a!, b!])
      set(a!, bush.pos, { kind: 'gather', targetId: bush.id })
      set(b!, bush.beside, { kind: 'gather', targetId: bush.id, path: [{ ...bush.pos }], target: { ...bush.pos } }, 1)
      step(w)
      expect(a!.activity.kind).toBe('gather')
      if (on) {
        expect(b!.position).toEqual(bush.beside)
        expect(b!.activity).toEqual(idle(w.tick))
      } else {
        expect(b!.position).toEqual(bush.pos)
        expect(b!.activity.kind).toBe('gather')
      }
    }
  })

  it('walks through a held tile that is not its last', () => {
    const w = world()
    const [a, b] = park(w)
    const from = openTile(w)
    const middle = { x: from.x + 1, y: from.y }
    const end = { x: from.x + 2, y: from.y }
    a!.inventory.food = 3
    a!.needs.hunger = 40
    set(a!, middle, { kind: 'eat' })
    set(b!, from, { kind: 'drink', path: [middle, end], target: end })
    w.config.tilesPerTick = 1
    step(w)
    expect(b!.position).toEqual(middle)
    step(w)
    expect(b!.position).toEqual(end)
  })

  it('of two walkers arriving on one tile in the same tick, the smaller id gets it', () => {
    const w = world()
    const [a, b] = park(w)
    const bush = bushFor(w, [a!, b!])
    const others = neighbors4(w.map, bush.pos).filter((p) => w.map.tiles[toIndex(w.map, p)] === 'grass')
    const fromB = others[1] ?? others[0]!
    set(a!, bush.beside, { kind: 'gather', targetId: bush.id, path: [{ ...bush.pos }], target: { ...bush.pos } })
    set(b!, fromB, { kind: 'gather', targetId: bush.id, path: [{ ...bush.pos }], target: { ...bush.pos } })
    step(w)
    expect(a!.position).toEqual(bush.pos)
    expect(a!.activity.kind).toBe('gather')
    expect(b!.position).toEqual(fromB)
    expect(b!.activity.kind).toBe('idle')
  })

  it('a newcomer working on a held tile steps to the first free neighbour, up, right, down, left', () => {
    const w = world()
    const [a, b, c] = park(w)
    const tile = openTile(w)
    a!.inventory.food = 3
    a!.needs.hunger = 40
    b!.inventory.food = 3
    b!.needs.hunger = 40
    set(a!, tile, { kind: 'eat' }, 0)
    // The tile above is held too, so the first free one is to the right.
    const up = neighbors4(w.map, tile)[0]!
    c!.inventory.food = 3
    c!.needs.hunger = 40
    set(c!, up, { kind: 'eat' }, 0)
    set(b!, tile, { kind: 'eat' }, 5)
    step(w)
    expect(a!.position).toEqual(tile)
    expect(b!.position).toEqual(neighbors4(w.map, tile)[1])
    expect(b!.activity.kind).toBe('eat')
    expect(b!.activity.workTicks).toBe(1)
  })

  it('the earlier activity keeps the tile whatever the ids', () => {
    const w = world()
    const [a, b] = park(w)
    const tile = openTile(w)
    for (const h of [a!, b!]) {
      h.inventory.food = 3
      h.needs.hunger = 40
    }
    set(b!, tile, { kind: 'eat' }, 0)
    set(a!, tile, { kind: 'eat' }, 5)
    step(w)
    expect(b!.position).toEqual(tile)
    expect(same(a!.position, tile)).toBe(false)
  })

  it('one gatherer per bush: a second gatherer pushed off it stops', () => {
    const w = world()
    const [a, b] = park(w)
    const bush = bushFor(w, [a!, b!])
    set(a!, bush.pos, { kind: 'gather', targetId: bush.id }, 0)
    set(b!, bush.pos, { kind: 'gather', targetId: bush.id }, 3)
    step(w)
    expect(a!.activity.kind).toBe('gather')
    expect(a!.activity.workTicks).toBe(1)
    expect(same(b!.position, bush.pos)).toBe(false)
    expect(b!.activity.kind).toBe('idle')
  })

  it('a newcomer with no free neighbour stops', () => {
    const w = world((sim) => {
      sim.humanCount = 6
    })
    const humans = park(w)
    const tile = openTile(w)
    const ring = neighbors4(w.map, tile)
    const all = [tile, ...ring]
    all.forEach((pos, i) => {
      const h = humans[i]!
      h.inventory.food = 3
      h.needs.hunger = 40
      set(h, pos, { kind: 'eat' }, 0)
    })
    const late = humans[5]!
    late.inventory.food = 3
    late.needs.hunger = 40
    set(late, tile, { kind: 'eat' }, 9)
    step(w)
    expect(late.position).toEqual(tile)
    expect(late.activity.kind).toBe('idle')
  })

  it('deer and humans resting in a shelter do not hold tiles', () => {
    const w = world()
    const [a, b] = park(w)
    const shelter = listStructures(w)[0]!
    const tile = { ...shelter.pos }
    set(a!, tile, { kind: 'rest', targetId: shelter.id, workTicks: 4 })
    a!.needs.energy = 10
    b!.inventory.food = 3
    b!.needs.hunger = 40
    set(b!, tile, { kind: 'eat' }, 5)
    step(w)
    expect(b!.position).toEqual(tile)
    expect(b!.activity.workTicks).toBe(1)
  })
})

describe('shelter entry tiles (solid shelters)', () => {
  function solid(): { w: WorldState; shelter: Structure; entry: TilePos } {
    const w = world((sim) => {
      sim.solidShelters = true
    })
    const shelter = listStructures(w)[0]!
    return { w, shelter, entry: entryOf(w.map, shelter)! }
  }

  it('a human working on an entry tile steps aside', () => {
    const { w, entry } = solid()
    const [a] = park(w)
    a!.inventory.food = 3
    a!.needs.hunger = 40
    set(a!, entry, { kind: 'eat' })
    step(w)
    expect(same(a!.position, entry)).toBe(false)
    expect(a!.activity.kind).toBe('eat')
  })

  it('a talker stepping off an entry tile stays beside its partner', () => {
    const { w, entry } = solid()
    const [a, b] = park(w)
    const below = { x: entry.x, y: entry.y + 1 }
    set(a!, entry, { kind: 'converse', targetId: b!.id, seeking: true, conversationTicks: 20 })
    set(b!, below, { kind: 'converse', targetId: a!.id, conversationTicks: 20 })
    step(w)
    expect(same(a!.position, entry)).toBe(false)
    expect(Math.abs(a!.position.x - below.x) + Math.abs(a!.position.y - below.y)).toBe(1)
    expect(a!.activity.kind).toBe('converse')
    expect(b!.activity.kind).toBe('converse')
  })

  it('one turned away from a full shelter rests outside beside the door, not on it', () => {
    const { w, shelter, entry } = solid()
    const humans = park(w)
    for (const h of humans.slice(0, 3)) {
      h.needs.energy = 10
      set(h, entry, { kind: 'rest', targetId: shelter.id, workTicks: 2 })
    }
    const late = humans[3]!
    late.needs.energy = 10
    set(late, entry, { kind: 'rest', targetId: null }, 5)
    step(w)
    expect(late.activity.kind).toBe('rest')
    expect(late.activity.targetId).toBeNull()
    expect(late.activity.workTicks).toBe(1)
    expect(same(late.position, entry)).toBe(false)
    for (const h of humans.slice(0, 3)) expect(h.position).toEqual(entry)
  })

  it('a walker to work does not stop on an entry tile; one walking in to rest does', () => {
    const { w, shelter, entry } = solid()
    const [a, b] = park(w)
    const below = { x: entry.x, y: entry.y + 1 }
    set(a!, below, { kind: 'drink', path: [{ ...entry }], target: { ...entry } })
    set(b!, { x: below.x + 1, y: below.y }, { kind: 'rest', targetId: shelter.id, path: [{ ...entry }], target: { ...entry } })
    b!.needs.energy = 10
    // Diagonal steps: b reaches the entry tile in one move.
    step(w)
    expect(a!.position).toEqual(below)
    expect(a!.activity.kind).toBe('idle')
    expect(b!.position).toEqual(entry)
  })

  it('the Creator cannot put a bush on an entry tile; a human may be moved there and steps aside to work', () => {
    // No starting shelter: the Creator's base is the map centre (D-078), and a shelter is added
    // on open grass beside it.
    const flatOrSolid = (solidOn: boolean) => {
      const w = world((sim) => {
        sim.startingShelter = false
        sim.solidShelters = solidOn
      })
      const pos = openBlock(w)
      const shelter: Structure = { id: 'shelter-90', kind: 'shelter', pos, size: 3 }
      w.structures[shelter.id] = shelter
      if (solidOn) stampShelter(w.map, shelter)
      return { w, entry: entryOf(w.map, shelter)! }
    }
    const flat = flatOrSolid(false)
    expect(validateCommand(flat.w, { type: 'place_food', pos: flat.entry, amount: 1 })).toBeNull()
    const { w, entry } = flatOrSolid(true)
    expect(validateCommand(w, { type: 'place_food', pos: entry, amount: 1 })).toBe('shelter_entry')
    expect(validateCommand(w, { type: 'place_food', pos: { x: entry.x + 1, y: entry.y }, amount: 1 })).toBeNull()
    const [a] = park(w)
    const moved = tick(w, [{ type: 'move_human', humanId: a!.id, pos: entry }])
    expect(moved.events.some((e) => e.type === 'creator.human_moved')).toBe(true)
    a!.inventory.food = 3
    a!.needs.hunger = 40
    set(a!, entry, { kind: 'eat' }, w.tick)
    step(w)
    expect(same(a!.position, entry)).toBe(false)
  })
})

describe('percepts and plans', () => {
  it('marks a seen human busy only while the flag is on', () => {
    for (const on of [true, false]) {
      const w = world((sim) => {
        sim.exclusiveSpots = on
      })
      const [a, b] = park(w)
      const tile = openTile(w)
      a!.inventory.food = 3
      set(a!, tile, { kind: 'eat' })
      set(b!, { x: tile.x + 2, y: tile.y }, { kind: 'explore', path: [{ x: tile.x + 3, y: tile.y }] })
      const seenA = perceive(w, b!).humans.find((h) => h.id === a!.id)!
      const seenB = perceive(w, a!).humans.find((h) => h.id === b!.id)!
      expect(seenA.busy).toBe(on ? true : undefined)
      expect(seenB.busy).toBeUndefined()
    }
  })

  const size: GridSize = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }

  /** Grass rows 10 to 14, x 0 to 20; water on row 15. The human stands at (5, 10). */
  function input(humans: SeenHuman[], change: (memory: Memory) => void = () => {}, solidOn = false): DecisionInput {
    const memory = createMemory(size.width * size.height)
    for (let y = 10; y <= 14; y++) {
      for (let x = 0; x <= 20; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
    }
    for (let x = 0; x <= 20; x++) memory.tiles[toIndex(size, { x, y: 15 })] = 'water'
    change(memory)
    return {
      self: {
        id: 'human-1',
        personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
        needs: { ...FULL, thirst: 30 },
        position: { x: 5, y: 10 },
        inventory: { food: 0, wood: 0 },
        status: { critical: [], speedMultiplier: 1 },
        activity: idle(0),
      },
      percepts: { tiles: [], food: [], shelters: [], humans },
      memory,
      config: { ...DEFAULT_CONFIG, exclusiveSpots: true, solidShelters: solidOn },
      tick: 100,
      rng: createRng(1),
    }
  }

  const busyAt = (id: string, pos: TilePos): SeenHuman => ({ id, pos, activity: 'drink', targetId: null, busy: true })

  it('a drink is planned to a free spot, or to a busy one when every known spot is busy', () => {
    expect(waterRoute(input([]))!.at(-1)).toEqual({ x: 5, y: 14 })
    expect(waterRoute(input([busyAt('human-2', { x: 5, y: 14 })]))!.at(-1)).not.toEqual({ x: 5, y: 14 })
    // Only one known drinking spot, and it is busy: the human still goes and waits there.
    const one = (memory: Memory) => {
      for (let x = 0; x <= 20; x++) memory.tiles[toIndex(size, { x, y: 15 })] = x === 5 ? 'water' : 'grass'
      memory.tiles[toIndex(size, { x: 5, y: 16 })] = null
      memory.tiles[toIndex(size, { x: 4, y: 15 })] = 'tree'
      memory.tiles[toIndex(size, { x: 6, y: 15 })] = 'tree'
    }
    expect(waterRoute(input([busyAt('human-2', { x: 5, y: 14 })], one))!.at(-1)).toEqual({ x: 5, y: 14 })
  })

  it('a drink is never planned on a remembered solid shelter entry tile', () => {
    // A 3x3 shelter at (4, 11) has its door at (5, 13) and its entry at (5, 14), beside water.
    const shelter = (memory: Memory) => {
      memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 4, y: 11 }, size: 3, lastSeenTick: 0 }
      for (let y = 11; y <= 13; y++) {
        for (let x = 4; x <= 6; x++) memory.tiles[toIndex(size, { x, y })] = 'structure'
      }
    }
    const path = waterRoute({ ...input([], shelter, true), self: { ...input([]).self, position: { x: 5, y: 10 } } })!
    expect(path.at(-1)).not.toEqual({ x: 5, y: 14 })
  })

  it('a gather avoids a bush someone works on; an approach avoids busy tiles', () => {
    const bushes = (memory: Memory) => {
      memory.places['food-1'] = { kind: 'food', pos: { x: 6, y: 10 }, lastKnownAmount: 3, lastSeenTick: 99 }
      memory.places['food-2'] = { kind: 'food', pos: { x: 12, y: 10 }, lastKnownAmount: 3, lastSeenTick: 99 }
    }
    expect(bushRoute(input([], bushes))!.id).toBe('food-1')
    expect(bushRoute(input([busyAt('human-2', { x: 6, y: 10 })], bushes))!.id).toBe('food-2')
    // Approaching a human at (10, 12): the nearest tile beside it, (9, 12), is busy.
    const path = approachRoute(input([busyAt('human-3', { x: 9, y: 12 })]), { x: 10, y: 12 })!
    expect(path.at(-1)).not.toEqual({ x: 9, y: 12 })
    expect(Math.abs(path.at(-1)!.x - 10) + Math.abs(path.at(-1)!.y - 12)).toBe(1)
  })
})

/** Throws if two humans that hold a tile stand on the same one, or one holds an entry tile. */
function expectOnePerTile(w: WorldState): void {
  const held = new Set<number>()
  const entries = new Set(
    w.config.solidShelters ? listStructures(w).map((s) => toIndex(w.map, entryOf(w.map, s)!)) : [],
  )
  for (const human of listHumans(w)) {
    if (!holdsSpot(human)) continue
    const index = toIndex(w.map, human.position)
    expect(held.has(index)).toBe(false)
    expect(entries.has(index)).toBe(false)
    held.add(index)
  }
}

describe('a long run with one human per work tile', () => {
  function newGame(seed: number, solidOn: boolean): WorldState {
    const sim = toSimConfig(normalizeOptions({ seed, humanCount: 12 }))
    sim.exclusiveSpots = true
    if (solidOn) sim.solidShelters = true
    return createWorld({ seed, sim })
  }

  /** Runs and checks every tick; returns the events and the longest run of ticks any human spent at 0 hunger or thirst. */
  function run(w: WorldState, ticks: number): { events: SimEvent[]; longestZero: number } {
    const events: SimEvent[] = []
    const zero = new Map<string, number>()
    let longestZero = 0
    for (let i = 0; i < ticks; i++) {
      events.push(...tick(w).events)
      expectOnePerTile(w)
      for (const human of listHumans(w)) {
        const atZero = human.needs.hunger === 0 || human.needs.thirst === 0
        const count = atZero ? (zero.get(human.id) ?? 0) + 1 : 0
        zero.set(human.id, count)
        longestZero = Math.max(longestZero, count)
      }
    }
    return { events, longestZero }
  }

  it.each([
    [1, false],
    [2, true],
    [3, false],
    [4, true],
  ])('seed %i, solid shelters %s: one per tile, nobody stuck at 0, same seed same result', { timeout: 300_000 }, (seed, solidOn) => {
    const a = newGame(seed, solidOn)
    const { events, longestZero } = run(a, 3000)
    expect(longestZero).toBe(0)
    expect(events.filter((e) => e.type === 'human.drank').length).toBeGreaterThan(50)
    expect(events.filter((e) => e.type === 'human.ate').length).toBeGreaterThan(50)
    expect(events.some((e) => e.type === 'human.conversed')).toBe(true)
    const b = newGame(seed, solidOn)
    for (let i = 0; i < 3000; i++) tick(b)
    expect(b).toEqual(a)
  })

  it('a crowded run with solid shelters and a starting shelter keeps one per tile', { timeout: 300_000 }, () => {
    const w = world((sim) => {
      sim.solidShelters = true
      sim.humanCount = 30
    }, 9)
    const { events } = run(w, 1000)
    expect(events.some((e) => e.type === 'human.rested' && e.data.sheltered)).toBe(true)
  })
})
