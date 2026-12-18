import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import {
  axisDelta,
  besideValue,
  distance,
  findPath,
  floodFill,
  indexAt,
  manhattan,
  moveTargets,
  neighbors4,
  stepsFrom,
  toIndex,
  wrapPos,
  type GridSize,
  type TilePos,
} from '../../src/shared/utils/grid'
import { periodicCells, periodicNoise } from '../../src/shared/utils/noise'
import { chooseExplorePath, isFrontier } from '../../src/simulation/ai/explore'
import { findRoute, searchFrom, searchMatching } from '../../src/simulation/ai/search'
import { DEFAULT_CONFIG, validateConfig, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { animalSystem } from '../../src/simulation/engine/systems/animals'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Traits, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { move } from '../../src/simulation/human/movement'
import { knownFirstHand } from '../../src/simulation/memory/heard'
import { createMemory, homeShelter } from '../../src/simulation/memory/memory'
import { perceive } from '../../src/simulation/perception/perceive'
import { listAnimals, listHumans, listStructures } from '../../src/simulation/selectors'
import { advanceShare } from '../../src/simulation/social/sharing'
import { advanceHunt } from '../../src/simulation/world/hunting'
import { placeLakes } from '../../src/simulation/world/structures'
import { generateTerrain } from '../../src/simulation/world/terrain'
import { reachableFrom } from '../../src/simulation/world/validate'

const JOINED: GridSize = { width: 10, height: 8, wrap: true }
const EDGED: GridSize = { width: 10, height: 8 }
const open = () => true

describe('grid maths on a joined map (D-075)', () => {
  it('takes the short way round, and the plain difference with hard edges', () => {
    expect(axisDelta(9, 0, 10, true)).toBe(1)
    expect(axisDelta(0, 9, 10, true)).toBe(-1)
    expect(axisDelta(2, 7, 10, true)).toBe(5)
    expect(axisDelta(7, 2, 10, true)).toBe(5)
    expect(axisDelta(0, 9, 10, false)).toBe(9)
    expect(distance(JOINED, { x: 0, y: 0 }, { x: 9, y: 7 })).toBe(1)
    expect(manhattan(JOINED, { x: 0, y: 0 }, { x: 9, y: 7 })).toBe(2)
    expect(distance(EDGED, { x: 0, y: 0 }, { x: 9, y: 7 })).toBe(9)
    expect(manhattan(EDGED, { x: 0, y: 0 }, { x: 9, y: 7 })).toBe(16)
  })

  it('folds positions back onto a joined map only', () => {
    expect(wrapPos(JOINED, { x: -1, y: 8 })).toEqual({ x: 9, y: 0 })
    expect(wrapPos(EDGED, { x: -1, y: 0 })).toBeNull()
    expect(indexAt(JOINED, 10, -1)).toBe(7 * 10)
    expect(indexAt(EDGED, 10, 0)).toBe(-1)
  })

  it('has neighbours across the seam', () => {
    expect(neighbors4(JOINED, { x: 0, y: 0 })).toEqual([
      { x: 0, y: 7 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 9, y: 0 },
    ])
    expect(neighbors4(EDGED, { x: 0, y: 0 })).toEqual([
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ])
    const cells = new Array<string>(80).fill('grass')
    cells[toIndex(JOINED, { x: 9, y: 3 })] = 'water'
    const spot = toIndex(JOINED, { x: 0, y: 3 })
    expect(besideValue(JOINED, cells, spot, 'water')).toBe(true)
    expect(besideValue(EDGED, cells, spot, 'water')).toBe(false)
  })

  it('walks across the seam and never cuts a corner there', () => {
    const path = findPath(JOINED, { x: 9, y: 4 }, (p) => p.x === 1 && p.y === 4, open)!
    expect(path).toEqual([
      { x: 9, y: 4 },
      { x: 0, y: 4 },
      { x: 1, y: 4 },
    ])
    // (0, 0) to (9, 7) is one diagonal step across both seams, unless a tile beside it is blocked.
    expect(moveTargets(JOINED, { x: 0, y: 0 }, open, true)).toContainEqual({ x: 9, y: 7 })
    const blocked = (p: TilePos) => !(p.x === 9 && p.y === 0)
    expect(moveTargets(JOINED, { x: 0, y: 0 }, blocked, true)).not.toContainEqual({ x: 9, y: 7 })
    expect(stepsFrom(JOINED, { x: 0, y: 0 }, blocked)[toIndex(JOINED, { x: 9, y: 7 })]).toBe(2)
  })

  it('gives the same steps and routes in the fast search as in findPath', () => {
    // Scattered rock, some of it on the seam.
    const tiles = Array.from({ length: 80 }, (_, i) => ((i * 7) % 5 === 3 ? 'rock' : 'grass'))
    const passable = (p: TilePos) => tiles[toIndex(JOINED, p)] === 'grass'
    const slow = stepsFrom(JOINED, { x: 0, y: 0 }, passable)
    expect([...searchFrom(JOINED, { x: 0, y: 0 }, (i) => tiles[i] === 'grass').steps]).toEqual(slow)
    expect([...searchMatching(JOINED, { x: 0, y: 0 }, tiles, 'grass').steps]).toEqual(slow)
    const goal = slow.indexOf(Math.max(...slow))
    expect(slow[goal]).toBeGreaterThan(1)
    expect(findRoute(JOINED, { x: 0, y: 0 }, (i) => i === goal, (i) => tiles[i] === 'grass')).toEqual(
      findPath(JOINED, { x: 0, y: 0 }, (p) => toIndex(JOINED, p) === goal, passable),
    )
  })

  it('reaches across the seam when filling', () => {
    // A wall down column 5: with joined edges the far side is still reached round the back.
    const wall = (p: TilePos) => p.x !== 5
    expect(floodFill(JOINED, { x: 0, y: 0 }, wall)[toIndex(JOINED, { x: 7, y: 0 })]).toBe(true)
    expect(floodFill(EDGED, { x: 0, y: 0 }, wall)[toIndex(EDGED, { x: 7, y: 0 })]).toBe(false)
  })

  it('refuses a joined map narrower than a full view', () => {
    expect(() => validateConfig({ ...DEFAULT_CONFIG, wrap: true, mapSize: 12 })).toThrow(/visionRadius/)
    expect(() => validateConfig({ ...DEFAULT_CONFIG, wrap: 'yes' as unknown as boolean })).toThrow(/wrap/)
  })
})

describe('terrain on a joined map (D-075)', () => {
  it('uses noise that repeats every map width, with no jump at the seam', () => {
    const size = 256
    const cells = periodicCells(size, 7)
    expect(cells).toBe(37)
    let seam = 0
    let inside = 0
    for (let y = 0; y < size; y++) {
      expect(periodicNoise(9, 0, y, size, cells)).toBe(periodicNoise(9, size, y, size, cells))
      seam = Math.max(seam, Math.abs(periodicNoise(9, size - 1, y, size, cells) - periodicNoise(9, 0, y, size, cells)))
      inside = Math.max(inside, Math.abs(periodicNoise(9, 100, y, size, cells) - periodicNoise(9, 101, y, size, cells)))
    }
    // A step across the seam changes the noise no more than a step anywhere else can.
    expect(seam).toBeLessThan(0.25)
    expect(inside).toBeLessThan(0.25)
  })

  it('keeps generation unchanged with wrap off', () => {
    const off = generateTerrain(5, DEFAULT_CONFIG)
    expect(off.wrap).toBe(false)
    const on = generateTerrain(5, { ...DEFAULT_CONFIG, wrap: true })
    expect(on.wrap).toBe(true)
    expect(on.tiles).not.toEqual(off.tiles)
  })

  it('digs lakes across the seam', () => {
    const config: SimConfig = { ...DEFAULT_CONFIG, mapSize: 64, wrap: true }
    let crossed = 0
    for (let seed = 0; seed < 10; seed++) {
      const map = { width: 64, height: 64, wrap: true, tiles: new Array<'grass'>(64 * 64).fill('grass') }
      const lakes = placeLakes(createRng(seed), map, config, { x: 1, y: 1 })
      for (const lake of lakes) {
        for (const pos of lake.water) expect(wrapPos(map, pos)).toBe(pos)
        const xs = lake.water.map((pos) => pos.x)
        const ys = lake.water.map((pos) => pos.y)
        if (Math.max(...xs) - Math.min(...xs) > 20 || Math.max(...ys) - Math.min(...ys) > 20) crossed++
      }
    }
    expect(crossed).toBeGreaterThan(0)
  })

  it('makes valid New Game worlds with no shelter straddling the seam', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const sim = toSimConfig(normalizeOptions({ seed }))
      // Not about wolves (T-043 C4).
      delete sim.wolves
      const world = createWorld({ seed, sim })
      const { map } = world
      expect(map.wrap).toBe(true)
      const reached = reachableFrom(map, world.spawnPoints[0]!)
      for (const resource of Object.values(world.resources)) {
        // A food bush is solid (D-082): it is gathered from a tile beside it.
        if (resource.kind === 'food') expect(neighbors4(map, resource.pos).some((pos) => reached[toIndex(map, pos)])).toBe(true)
        else expect(resource.accessTiles.length).toBeGreaterThan(0)
      }
      for (let i = 0; i < 1500; i++) tick(world)
      for (const { pos, size } of listStructures(world)) {
        expect(pos.x + size).toBeLessThanOrEqual(map.width)
        expect(pos.y + size).toBeLessThanOrEqual(map.height)
      }
    }
  })
})

/** A small joined world with an open band of grass, rows 28 to 36, right round the map. */
function seamWorld(): WorldState {
  const sim: SimConfig = structuredClone({
    ...DEFAULT_CONFIG,
    mapSize: 64,
    wrap: true,
    humanCount: 2,
    lake: { ...DEFAULT_CONFIG.lake, count: 1, nearCount: 1 },
    groves: { ...DEFAULT_CONFIG.groves, count: 2, nearCount: 1 },
  })
  sim.animals.enabled = true
  sim.animals.count = 1
  const world = createWorld({ seed: 2, sim })
  for (let y = 28; y <= 36; y++) {
    for (let x = 0; x < 64; x++) world.map.tiles[toIndex(world.map, { x, y })] = 'grass'
  }
  for (const id of Object.keys(world.resources)) delete world.resources[id]
  for (const human of listHumans(world)) {
    human.memory.tiles = [...world.map.tiles]
    human.needs = { hunger: 90, thirst: 90, energy: 90, social: 90 }
    human.activity = idle(world.tick)
  }
  return world
}

function pair(world: WorldState): [Human, Human] {
  const [a, b] = listHumans(world)
  return [a!, b!]
}

describe('humans and animals across the seam (D-075)', () => {
  it('walk across the seam on a route that goes the short way', () => {
    const world = seamWorld()
    const [a] = pair(world)
    a.position = { x: 62, y: 32 }
    const path = findRoute(world.map, a.position, (i) => i === toIndex(world.map, { x: 1, y: 32 }), (i) => world.map.tiles[i] === 'grass')!
    expect(path.map((p) => p.x)).toEqual([62, 63, 0, 1])
    a.activity = { ...a.activity, kind: 'explore', path: path.slice(1), target: path.at(-1)! }
    move(a, 1)
    expect(a.position).toEqual({ x: 63, y: 32 })
    move(a, 2)
    expect(a.position).toEqual({ x: 1, y: 32 })
  })

  it('see tiles, bushes, humans, deer and shelters beyond the seam', () => {
    const world = seamWorld()
    const [a, b] = pair(world)
    a.position = { x: 0, y: 32 }
    b.position = { x: 62, y: 32 }
    const deer = listAnimals(world)[0]!
    deer.pos = { x: 60, y: 31 }
    world.resources['food-x'] = { id: 'food-x', kind: 'food', pos: { x: 61, y: 33 }, amount: 2, capacity: 5, regrowProgress: 0 }
    world.structures['shelter-x'] = { id: 'shelter-x', kind: 'shelter', pos: { x: 58, y: 34 }, size: 3, builderId: null, level: 0 }
    const seen = perceive(world, a)
    expect(seen.tiles.map((t) => t.index)).toContain(toIndex(world.map, { x: 63, y: 32 }))
    expect(seen.tiles.map((t) => t.index)).toContain(toIndex(world.map, { x: 0, y: 26 }))
    expect(new Set(seen.tiles.map((t) => t.index)).size).toBe(seen.tiles.length)
    expect(seen.humans.map((h) => h.id)).toEqual([b.id])
    expect(seen.animals!.map((d) => d.id)).toEqual([deer.id])
    expect(seen.food.map((f) => f.id)).toEqual(['food-x'])
    expect(seen.shelters.map((s) => s.id)).toEqual(['shelter-x'])
  })

  it('approach and talk to a partner on the other side of the seam', () => {
    const world = seamWorld()
    const [a, b] = pair(world)
    a.position = { x: 62, y: 32 }
    b.position = { x: 1, y: 32 }
    a.needs.social = 30
    a.personality.sociability = 0.8
    // b rests, so it does not start a Socialize of its own, but is glad to talk.
    b.needs.social = 20
    b.personality.sociability = 1
    b.needs.energy = 50
    b.activity = { ...idle(world.tick), kind: 'rest', target: { ...b.position } }
    const events: SimEvent[] = []
    for (let i = 0; i < 100 && !events.some((e) => e.type === 'human.conversed'); i++) {
      events.push(...tick(world).events)
      // The short way: a never goes further than one tile past the seam.
      expect([61, 62, 63, 0]).toContain(a.position.x)
    }
    expect(events.map((e) => e.type)).toContain('human.conversation_started')
    expect(events.map((e) => e.type)).toContain('human.conversed')
  })

  it('hunt a deer and share food with a human across the seam', () => {
    const world = seamWorld()
    const [a, b] = pair(world)
    const deer = listAnimals(world)[0]!
    a.position = { x: 63, y: 32 }
    deer.pos = { x: 0, y: 32 }
    a.activity = { ...a.activity, kind: 'hunt', targetId: deer.id, path: [] }
    const events: SimEvent[] = []
    for (let i = 0; i < world.config.animals.huntTicks; i++) advanceHunt(world, a, events)
    expect(events.map((e) => e.type)).toEqual(['human.hunted'])

    world.config.social.sharing.enabled = true
    b.position = { x: 0, y: 32 }
    b.needs.hunger = 30
    b.inventory.food = 0
    a.activity = { ...a.activity, kind: 'share_food', targetId: b.id, path: [] }
    const shared: SimEvent[] = []
    advanceShare(world, a, shared)
    expect(shared.map((e) => e.type)).toEqual(['human.shared_food'])
  })

  it('let deer step across the seam', () => {
    const world = seamWorld()
    const deer = listAnimals(world)[0]!
    for (const human of listHumans(world)) human.position = { x: 30, y: 30 }
    // Only (63, 32) and (0, 32) are open, so the deer can only step across the seam and back.
    for (let y = 28; y <= 36; y++) {
      for (let x = 0; x < 64; x++) world.map.tiles[toIndex(world.map, { x, y })] = 'rock'
    }
    world.map.tiles[toIndex(world.map, { x: 63, y: 32 })] = 'grass'
    world.map.tiles[toIndex(world.map, { x: 0, y: 32 })] = 'grass'
    deer.pos = { x: 63, y: 32 }
    const xs = new Set<number>()
    for (let i = 0; i < 80; i++) {
      world.tick = i * world.config.animals.moveEveryTicks
      animalSystem(world)
      xs.add(deer.pos.x)
    }
    expect([...xs].sort((p, q) => p - q)).toEqual([0, 63])
  })
})

describe('memory and exploring across the seam (D-075)', () => {
  const size: GridSize = { width: 20, height: 20, wrap: true }
  const edged: GridSize = { width: 20, height: 20 }

  it('knows water beside a drinking spot across the seam', () => {
    const memory = createMemory(400)
    memory.tiles[toIndex(size, { x: 0, y: 10 })] = 'grass'
    memory.tiles[toIndex(size, { x: 19, y: 10 })] = 'water'
    const fact = { kind: 'water' as const, pos: { x: 0, y: 10 } }
    expect(knownFirstHand(memory, size, fact, { sameWaterRadius: 0 })).toBe(true)
    expect(knownFirstHand(memory, edged, fact, { sameWaterRadius: 0 })).toBe(false)
    memory.tiles[toIndex(size, { x: 0, y: 10 })] = null
    expect(knownFirstHand(memory, size, { ...fact, pos: { x: 2, y: 10 } }, { sameWaterRadius: 3 })).toBe(true)
    expect(knownFirstHand(memory, edged, { ...fact, pos: { x: 2, y: 10 } }, { sameWaterRadius: 3 })).toBe(false)
  })

  it('calls the shelter nearest round the seam home', () => {
    const memory = createMemory(64 * 64)
    memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 20, y: 30 }, size: 3, lastSeenTick: 0 }
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 60, y: 30 }, size: 3, lastSeenTick: 0 }
    const from = { x: 1, y: 31 }
    expect(homeShelter(memory, { width: 64, height: 64, wrap: true }, from)).toBe(memory.places['shelter-2'])
    expect(homeShelter(memory, { width: 64, height: 64 }, from)).toBe(memory.places['shelter-1'])
  })

  it('finds a frontier beside unseen tiles across the seam and explores the short way', () => {
    const memory = createMemory(400)
    memory.tiles.fill('grass')
    for (let y = 0; y < 20; y++) memory.tiles[toIndex(size, { x: 19, y })] = null
    expect(isFrontier(size, memory, { x: 0, y: 5 })).toBe(true)
    expect(isFrontier(edged, memory, { x: 0, y: 5 })).toBe(false)
    const traits: Traits = {
      curiosity: 0.5,
      sociability: 0.5,
      diligence: 0.5,
      caution: 0.5,
      courage: 0.5,
      generosity: 0.5,
      patience: 0.5,
    }
    const from = { x: 2, y: 10 }
    const joined = chooseExplorePath(size, memory, from, traits, createRng(1), DEFAULT_CONFIG)!
    expect(joined.at(-1)!.x).toBe(0)
    const plain = chooseExplorePath(edged, memory, from, traits, createRng(1), DEFAULT_CONFIG)!
    expect(plain.at(-1)!.x).toBe(18)
  })
})
