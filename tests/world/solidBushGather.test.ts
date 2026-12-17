/** Reaching and gathering solid food bushes (D-082, T-044 P2). */
import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import { manhattan, neighbors4, toIndex, type GridSize, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { bushRoute } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { tick } from '../../src/simulation/engine/tick'
import type { FoodNode, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import type { SeenHuman } from '../../src/simulation/perception/perceive'
import { listHumans, listResources } from '../../src/simulation/selectors'
import { holdsSpot } from '../../src/simulation/world/workSpots'

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }

const same = (a: TilePos, b: TilePos) => a.x === b.x && a.y === b.y

function bushesOf(world: WorldState): FoodNode[] {
  return listResources(world).filter((r): r is FoodNode => r.kind === 'food')
}

describe('routes to a solid bush (D-082)', () => {
  const size: GridSize = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }

  /** Remembered grass on rows 10 to 14, x 0 to 20 and the last two columns; the human stands at (5, 12). */
  function input(
    bushes: Record<string, TilePos>,
    options: { humans?: SeenHuman[]; wrap?: boolean; bushTile?: 'bush' | 'grass'; change?: (memory: Memory) => void } = {},
  ): DecisionInput {
    const { humans = [], wrap = false, bushTile = 'bush', change = () => {} } = options
    const memory: Memory = createMemory(size.width * size.height)
    for (let y = 10; y <= 14; y++) {
      for (const x of [...Array.from({ length: 21 }, (_, i) => i), size.width - 2, size.width - 1]) {
        memory.tiles[toIndex(size, { x, y })] = 'grass'
      }
    }
    for (const [id, pos] of Object.entries(bushes)) {
      memory.tiles[toIndex(size, pos)] = bushTile
      memory.places[id] = { kind: 'food', pos, lastKnownAmount: 3, lastSeenTick: 99 }
    }
    change(memory)
    return {
      self: {
        id: 'human-1',
        personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
        needs: { ...FULL, hunger: 30 },
        position: { x: 5, y: 12 },
        inventory: { food: 0, wood: 0 },
        status: { critical: [], speedMultiplier: 1 },
        activity: idle(0),
      },
      percepts: { tiles: [], food: [], shelters: [], humans },
      memory,
      config: { ...DEFAULT_CONFIG, solidBushes: true, exclusiveSpots: true, wrap },
      tick: 100,
      rng: createRng(1),
    }
  }

  const gathering = (id: string, pos: TilePos, targetId: string): SeenHuman => ({
    id,
    pos,
    activity: 'gather',
    targetId,
    busy: true,
  })

  it('ends on the nearest tile beside the bush, never on it, also when memory shows grass there', () => {
    for (const bushTile of ['bush', 'grass'] as const) {
      const found = bushRoute(input({ 'food-1': { x: 9, y: 12 } }, { bushTile }))!
      expect(found.id).toBe('food-1')
      expect(found.path.at(-1)).toEqual({ x: 8, y: 12 })
      expect(found.path.some((p) => same(p, { x: 9, y: 12 }))).toBe(false)
    }
  })

  it('reaches the side across the seam of a joined map (D-075)', () => {
    const found = bushRoute(input({ 'food-1': { x: size.width - 1, y: 12 } }, { wrap: true }))
    expect(found!.path.at(-1)).toEqual({ x: 0, y: 12 })
    // With hard edges the far side of that bush is not reachable from here.
    expect(bushRoute(input({ 'food-1': { x: size.width - 1, y: 12 } }))).toBeNull()
  })

  it('a tile beside two bushes goes to the smaller id', () => {
    // Rock leaves only row 12 open up to x 6, so (7, 12), beside both bushes, is the nearest goal.
    const corridor = (memory: Memory) => {
      for (const y of [10, 11, 13, 14]) {
        for (let x = 0; x <= 6; x++) memory.tiles[toIndex(size, { x, y })] = 'rock'
      }
    }
    const found = bushRoute(input({ 'food-2': { x: 8, y: 12 }, 'food-1': { x: 7, y: 11 } }, { change: corridor }))!
    expect(found.path.at(-1)).toEqual({ x: 7, y: 12 })
    expect(found.id).toBe('food-1')
  })

  it('a bush someone in view gathers is tried last: another first, else wait beside it', () => {
    const bushes = { 'food-1': { x: 9, y: 12 }, 'food-2': { x: 15, y: 12 } }
    const busy = [gathering('human-2', { x: 9, y: 11 }, 'food-1')]
    expect(bushRoute(input(bushes, { humans: busy }))!.id).toBe('food-2')
    const only = bushRoute(input({ 'food-1': { x: 9, y: 12 } }, { humans: busy }))!
    expect(only.id).toBe('food-1')
    expect(manhattan(size, only.path.at(-1)!, { x: 9, y: 12 })).toBe(1)
    // With exclusiveSpots off nobody is busy, so the nearest bush is picked.
    const off = input(bushes, { humans: [{ ...busy[0]!, busy: undefined }] })
    expect(bushRoute({ ...off, config: { ...off.config, exclusiveSpots: false } })!.id).toBe('food-1')
  })
})

function solidWorld(change: (sim: SimConfig) => void = () => {}, seed = 2): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.solidBushes = true
  change(sim)
  return createWorld({ seed, sim })
}

function step(world: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  world.tick += 1
  actionSystem(world, events)
  return events
}

/** Parks every human idle with full needs, far apart, and returns them. */
function park(world: WorldState): Human[] {
  const humans = listHumans(world)
  humans.forEach((human, i) => {
    human.needs = { ...FULL }
    human.inventory = { food: 0, wood: 0 }
    human.activity = idle(world.tick)
    human.position = { x: 2 + i * 3, y: 2 }
  })
  return humans
}

function gatherAt(human: Human, pos: TilePos, bush: FoodNode, startedTick = 0): void {
  human.position = { ...pos }
  human.activity = { ...idle(startedTick), kind: 'gather', target: { ...pos }, targetId: bush.id }
  human.memory.places[bush.id] = { kind: 'food', pos: { ...bush.pos }, lastKnownAmount: bush.amount, lastSeenTick: 0 }
}

describe('gathering a solid bush (D-082)', () => {
  const ticksPerUnit = DEFAULT_CONFIG.actions.gatherTicksPerUnit

  it('works from each of the four sides', () => {
    const sides = neighbors4(solidWorld().map, bushesOf(solidWorld())[0]!.pos)
    expect(sides).toHaveLength(4)
    for (const side of sides) {
      const world = solidWorld()
      const [human] = park(world)
      const bush = bushesOf(world)[0]!
      bush.amount = bush.capacity
      gatherAt(human!, side, bush)
      for (let i = 0; i < ticksPerUnit; i++) step(world)
      expect(human!.inventory.food).toBe(1)
      expect(bush.amount).toBe(bush.capacity - 1)
    }
  })

  it('does not work from a diagonal tile or from further away; the human stops with no event', () => {
    for (const [dx, dy] of [
      [1, 1],
      [-1, -1],
      [2, 0],
      [0, -2],
    ] as const) {
      const world = solidWorld()
      const [human] = park(world)
      const bush = bushesOf(world)[0]!
      bush.amount = bush.capacity
      gatherAt(human!, { x: bush.pos.x + dx, y: bush.pos.y + dy }, bush)
      const events: SimEvent[] = []
      for (let i = 0; i < ticksPerUnit; i++) events.push(...step(world))
      expect(human!.activity.kind).toBe('idle')
      expect(human!.inventory.food).toBe(0)
      expect(bush.amount).toBe(bush.capacity)
      expect(events).toEqual([])
    }
  })

  it('one gatherer per bush with exclusiveSpots: the earlier activity keeps it, whatever the ids', () => {
    for (const [first, second] of [
      [0, 1],
      [1, 0],
    ] as const) {
      const world = solidWorld((sim) => (sim.exclusiveSpots = true))
      const humans = park(world)
      const bush = bushesOf(world)[0]!
      bush.amount = bush.capacity
      const [up, , down] = neighbors4(world.map, bush.pos)
      gatherAt(humans[first]!, up!, bush, 0)
      gatherAt(humans[second]!, down!, bush, 1)
      for (let i = 0; i < ticksPerUnit; i++) step(world)
      expect(humans[first]!.inventory.food).toBe(1)
      expect(humans[second]!.inventory.food).toBe(0)
      expect(humans[second]!.activity.kind).toBe('idle')
      expect(humans[second]!.position).toEqual(down)
    }
  })

  it('without exclusiveSpots two humans gather one bush from two sides', () => {
    const world = solidWorld()
    const humans = park(world)
    const bush = bushesOf(world)[0]!
    bush.amount = bush.capacity
    const [up, , down] = neighbors4(world.map, bush.pos)
    gatherAt(humans[0]!, up!, bush, 0)
    gatherAt(humans[1]!, down!, bush, 1)
    for (let i = 0; i < ticksPerUnit; i++) step(world)
    expect(humans[0]!.inventory.food).toBe(1)
    expect(humans[1]!.inventory.food).toBe(1)
  })
})

/** New Game settings with solid bushes, as P4 will turn them on. */
function newGame(seed: number, solidBushes: boolean, change: (sim: SimConfig) => void = () => {}): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount: 12 }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  if (solidBushes) sim.solidBushes = true
  change(sim)
  return createWorld({ seed, sim })
}

/** Humans gathering `bushId` with nothing left to walk. */
function gatherersOf(world: WorldState, bushId: string): Human[] {
  return listHumans(world).filter(
    (h) => h.activity.kind === 'gather' && holdsSpot(h) && h.activity.targetId === bushId,
  )
}

describe('waiting for a taken bush (D-082)', () => {
  it('a hungry human beside a bush another gathers waits, then gathers it, and never starves', () => {
    const world = newGame(5, true, (sim) => {
      sim.humanCount = 2
      sim.animals.enabled = false
      // Food must come from the bush, not from the holder's hands.
      sim.social.sharing.enabled = false
    })
    const bush = bushesOf(world)[0]!
    // The only food in the world: the waiter cannot go elsewhere.
    for (const other of bushesOf(world)) if (other !== bush) delete world.resources[other.id]
    bush.amount = bush.capacity
    const [holder, waiter] = listHumans(world)
    const [up, , down] = neighbors4(world.map, bush.pos)
    const known = { kind: 'food' as const, pos: { ...bush.pos }, lastKnownAmount: bush.amount, lastSeenTick: world.tick }
    for (const human of [holder!, waiter!]) {
      human.memory.places = { [bush.id]: { ...known } }
      human.needs = { ...FULL }
      human.inventory = { food: 0, wood: 0 }
    }
    // The holder takes two units and is then full; three are left for the waiter.
    holder!.inventory.food = DEFAULT_CONFIG.actions.inventoryCapacity - 2
    gatherAt(holder!, up!, bush, world.tick)
    waiter!.position = { ...down! }
    waiter!.needs.hunger = 10
    waiter!.activity = idle(world.tick)

    let waited = 0
    let waiterGathered = -1
    for (let i = 0; i < 300 && waiterGathered < 0; i++) {
      tick(world)
      const gatherers = gatherersOf(world, bush.id)
      expect(gatherers.length).toBeLessThanOrEqual(1)
      expect(waiter!.needs.hunger).toBeGreaterThan(0)
      if (gatherers[0] === waiter && waiter!.inventory.food > 0) waiterGathered = i
      else if (gatherers[0] === holder) waited++
    }
    expect(waited).toBeGreaterThan(0)
    expect(waiterGathered).toBeGreaterThan(0)
    expect(waiterGathered).toBeLessThan(100)
    expect(waiter!.position).not.toEqual(bush.pos)
  })
})

interface RunStats {
  ate: number
  /** Food units taken from bushes. */
  gathered: number
  hungerZeroTicks: number
  longestStuck: number
}

/**
 * Runs a world and checks every tick that nobody stands on a bush tile and that no bush has two
 * gatherers. `longestStuck` is the longest run of ticks a hungry human with no food spent beside
 * a bush with food without gathering it.
 */
function run(world: WorldState, ticks: number): RunStats {
  const stats: RunStats = { ate: 0, gathered: 0, hungerZeroTicks: 0, longestStuck: 0 }
  const stuck = new Map<string, number>()
  for (let i = 0; i < ticks; i++) {
    const before = new Map(bushesOf(world).map((b) => [b.id, b.amount]))
    stats.ate += tick(world).events.filter((e) => e.type === 'human.ate').length
    const bushes = bushesOf(world)
    for (const bush of bushes) {
      expect(gatherersOf(world, bush.id).length).toBeLessThanOrEqual(1)
      // Only gathering takes food from a bush.
      stats.gathered += Math.max(0, before.get(bush.id)! - bush.amount)
    }
    for (const human of listHumans(world)) {
      expect(world.map.tiles[toIndex(world.map, human.position)]).toBe('grass')
      if (human.needs.hunger === 0) stats.hungerZeroTicks++
      const beside = bushes.some((b) => b.amount > 0 && manhattan(world.map, human.position, b.pos) === 1)
      const waiting = beside && human.activity.kind !== 'gather' && human.inventory.food === 0 && human.needs.hunger < 30
      const count = waiting ? (stuck.get(human.id) ?? 0) + 1 : 0
      stuck.set(human.id, count)
      stats.longestStuck = Math.max(stats.longestStuck, count)
    }
  }
  return stats
}

describe('a long New Game run with solid bushes (D-082)', () => {
  it.each([1, 2, 3])('seed %i: nobody on a bush, one gatherer per bush, humans gather and eat, nobody stuck', { timeout: 300_000 }, (seed) => {
    const stats = run(newGame(seed, true), 3000)
    expect(stats.gathered).toBeGreaterThan(10)
    expect(stats.ate).toBeGreaterThan(50)
    expect(stats.longestStuck).toBeLessThan(60)
  })
})
