import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { neighbors4, toIndex, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { gatherWoodPlan, treeRoute } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { treeToChop } from '../../src/simulation/engine/systems/action'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import { listHumans } from '../../src/simulation/selectors'
import { woodLeft } from '../../src/simulation/world/trees'

/** Far from the starting shelter, so the other humans stay out of the way. */
const SPOT = { x: 40, y: 40 }

/**
 * A world with the first human on grass at `SPOT`, set to chop wood there. Of its four
 * neighbours, in `neighbors4` order (up, right, down, left), those in `trees` are trees and
 * the others grass.
 */
function choppingWorld(seed: number, trees: number[]): { world: WorldState; human: Human; around: number[] } {
  const world = createWorld({ seed })
  const { map } = world
  const human = listHumans(world)[0]!
  map.tiles[toIndex(map, SPOT)] = 'grass'
  const around = neighbors4(map, SPOT).map((pos) => toIndex(map, pos))
  around.forEach((index, slot) => {
    map.tiles[index] = trees.includes(slot) ? 'tree' : 'grass'
  })
  human.position = { ...SPOT }
  // Full needs, so no priority rule interrupts the work.
  human.needs = { hunger: 100, thirst: 100, energy: 100, social: 100 }
  human.activity = { ...idle(world.tick), kind: 'gather_wood', target: { ...SPOT } }
  return { world, human, around }
}

describe('chopping a tree tile (D-073)', () => {
  it('takes one unit every gatherWoodTicksPerUnit ticks and fells the tree into grass', () => {
    const { world, human, around } = choppingWorld(3, [0])
    const tree = around[0]!
    const per = DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit
    for (let i = 0; i < per - 1; i++) tick(world)
    expect(human.inventory.wood).toBe(0)
    tick(world)
    expect(human.inventory.wood).toBe(1)
    expect(woodLeft(world, tree)).toBe(DEFAULT_CONFIG.woodPerTree - 1)
    expect(world.treeWood).toEqual({ [String(tree)]: DEFAULT_CONFIG.woodPerTree - 1 })
    for (let i = 0; i < per * (DEFAULT_CONFIG.woodPerTree - 1); i++) tick(world)
    expect(human.inventory.wood).toBe(DEFAULT_CONFIG.woodPerTree)
    expect(world.map.tiles[tree]).toBe('grass')
    expect(world.treeWood).toEqual({})
    expect(human.activity.kind).not.toBe('gather_wood')
    expect(human.inventory.food).toBe(0)
    // The human sees the felled tree as grass.
    tick(world)
    expect(human.memory.tiles[tree]).toBe('grass')
  })

  it('goes on with the next tree beside it once one is felled', () => {
    const { world, human, around } = choppingWorld(3, [0, 2])
    world.config.actions.woodInventoryCapacity = 5
    world.config.woodPerTree = 2
    for (let i = 0; i < DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit * 3; i++) tick(world)
    expect(human.inventory.wood).toBe(3)
    expect(world.map.tiles[around[0]!]).toBe('grass')
    expect(woodLeft(world, around[2]!)).toBe(1)
    expect(human.activity.kind).toBe('gather_wood')
  })

  it('picks the first tree in neighbors4 order, preferring one already chopped', () => {
    const { world, around } = choppingWorld(3, [0, 1, 3])
    expect(treeToChop(world, SPOT)).toBe(around[0])
    world.treeWood = { [String(around[3]!)]: 1 }
    expect(treeToChop(world, SPOT)).toBe(around[3])
    world.treeWood[String(around[1]!)] = 2
    expect(treeToChop(world, SPOT)).toBe(around[1])
  })

  it('stops when the human carries woodInventoryCapacity', () => {
    const { world, human, around } = choppingWorld(4, [1])
    world.config.actions.woodInventoryCapacity = 2
    for (let i = 0; i < DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit * 2; i++) tick(world)
    expect(human.inventory.wood).toBe(2)
    expect(woodLeft(world, around[1]!)).toBe(DEFAULT_CONFIG.woodPerTree - 2)
    expect(human.activity.kind).not.toBe('gather_wood')
  })

  it('takes nothing when already at woodInventoryCapacity', () => {
    const { world, human, around } = choppingWorld(6, [2])
    human.inventory.wood = world.config.actions.woodInventoryCapacity
    for (let i = 0; i < DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit * 3; i++) tick(world)
    expect(human.inventory.wood).toBe(world.config.actions.woodInventoryCapacity)
    expect(woodLeft(world, around[2]!)).toBe(DEFAULT_CONFIG.woodPerTree)
    expect(world.treeWood).toBeUndefined()
  })

  it('stops with no event when no tree stands beside it', () => {
    const { world, human } = choppingWorld(5, [])
    const { events } = tick(world)
    expect(human.inventory.wood).toBe(0)
    expect(human.activity.kind).toBe('idle')
    expect(events.some((e) => e.type === 'human.found_empty')).toBe(false)
  })

  it('a world created today starts every human with no wood', () => {
    for (const human of Object.values(createWorld({ seed: 6 }).humans)) {
      expect(human.inventory.wood).toBe(0)
    }
  })
})

describe('walking to chop (D-073)', () => {
  /** The human at `SPOT` walks four tiles down to `goal`; the tile below `goal` is `below`. */
  function walkingWorld(below: 'tree' | 'grass'): { world: WorldState; human: Human } {
    const { world, human } = choppingWorld(8, [])
    const { map } = world
    const path: TilePos[] = []
    for (let dy = 1; dy <= 4; dy++) path.push({ x: SPOT.x, y: SPOT.y + dy })
    const goal = path.at(-1)!
    for (const pos of [...path, ...neighbors4(map, goal)]) map.tiles[toIndex(map, pos)] = 'grass'
    map.tiles[toIndex(map, { x: goal.x, y: goal.y + 1 })] = below
    human.activity = { ...idle(world.tick), kind: 'gather_wood', target: goal, path }
    return { world, human }
  }

  it('keeps walking while memory shows a tree beside the target', () => {
    const { world, human } = walkingWorld('tree')
    tick(world)
    expect(human.activity.kind).toBe('gather_wood')
    expect(human.position).not.toEqual(SPOT)
  })

  it('stops with no event once memory shows no tree beside the target', () => {
    const { world, human } = walkingWorld('grass')
    const { events } = tick(world)
    expect(human.activity.kind).toBe('idle')
    expect(human.position).toEqual(SPOT)
    expect(events.some((e) => e.type === 'human.found_empty')).toBe(false)
  })
})

/** Known grass along row 50 from x = 0 to x = 20. */
function corridor(): Memory {
  const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
  const memory = createMemory(size.width * size.height)
  for (let x = 0; x <= 20; x++) memory.tiles[toIndex(size, { x, y: 50 })] = 'grass'
  return memory
}

function input(memory: Memory, wood = 0, tick = 100): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { hunger: 100, thirst: 100, energy: 100, social: 100 },
      position: { x: 0, y: 50 },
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

function addTree(memory: Memory, pos: TilePos): void {
  memory.tiles[toIndex({ width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }, pos)] = 'tree'
}

describe('planning to chop wood (D-073)', () => {
  it('walks to the nearest remembered grass beside a remembered tree, with no target id', () => {
    const memory = corridor()
    addTree(memory, { x: 15, y: 49 })
    addTree(memory, { x: 10, y: 51 })
    const plan = gatherWoodPlan(input(memory))!
    expect(plan.kind).toBe('gather_wood')
    expect(plan.targetId).toBeNull()
    expect(plan.target).toEqual({ x: 10, y: 50 })
  })

  it('chops where it stands when a tree is beside it', () => {
    const memory = corridor()
    addTree(memory, { x: 0, y: 49 })
    const plan = gatherWoodPlan(input(memory))!
    expect(plan.target).toEqual({ x: 0, y: 50 })
    expect(plan.path).toEqual([])
  })

  it('does nothing when no tree is known or the human carries all it can', () => {
    expect(gatherWoodPlan(input(corridor()))).toBeNull()
    expect(treeRoute(input(corridor()))).toBeNull()
    const memory = corridor()
    addTree(memory, { x: 5, y: 49 })
    expect(gatherWoodPlan(input(memory, DEFAULT_CONFIG.actions.woodInventoryCapacity))).toBeNull()
  })

  // Only building asks for wood (T-030b), and with 3 humans and shelterCapacity 3 the shelter is
  // never full, so nobody wants to build in the default world.
  it('is not chosen by the AI in the default world: no human chops in a long run', () => {
    const world = createWorld({ seed: 11 })
    const before = world.map.tiles.slice()
    for (let i = 0; i < 3000; i++) {
      tick(world)
      for (const human of Object.values(world.humans)) {
        expect(human.activity.kind).not.toBe('gather_wood')
        expect(human.inventory.wood).toBe(0)
      }
    }
    expect(world.map.tiles).toEqual(before)
    expect(world.treeWood).toBeUndefined()
    // Trees are seen and remembered as tiles all the same.
    expect(Object.values(world.humans).some((human) => human.memory.tiles.includes('tree'))).toBe(true)
  })
})
