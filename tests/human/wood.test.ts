import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { gatherWoodPlan, treeRoute } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, TreeNode, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import { getKnowledge } from '../../src/simulation/selectors'

function firstTree(world: WorldState): TreeNode {
  return Object.values(world.resources).find((r): r is TreeNode => r.kind === 'tree')!
}

/** A world with one human standing on the first tree, set to gather wood there. */
function choppingWorld(seed: number): { world: WorldState; human: Human; tree: TreeNode } {
  const world = createWorld({ seed })
  const human = Object.values(world.humans)[0]!
  const tree = firstTree(world)
  human.position = { ...tree.pos }
  // Full needs, so no priority rule interrupts the work.
  human.needs = { hunger: 100, thirst: 100, energy: 100, social: 100 }
  human.activity = { ...idle(world.tick), kind: 'gather_wood', target: { ...tree.pos }, targetId: tree.id }
  return { world, human, tree }
}

describe('gathering wood (T-030a)', () => {
  it('takes one unit every gatherWoodTicksPerUnit ticks until the tree is empty', () => {
    const { world, human, tree } = choppingWorld(3)
    const per = DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit
    for (let i = 0; i < per - 1; i++) tick(world)
    expect(human.inventory.wood).toBe(0)
    tick(world)
    expect(human.inventory.wood).toBe(1)
    expect(tree.amount).toBe(DEFAULT_CONFIG.woodCapacity - 1)
    for (let i = 0; i < per * (DEFAULT_CONFIG.woodCapacity - 1); i++) tick(world)
    expect(human.inventory.wood).toBe(DEFAULT_CONFIG.woodCapacity)
    expect(tree.amount).toBe(0)
    expect(human.activity.kind).not.toBe('gather_wood')
    expect(human.inventory.food).toBe(0)
  })

  it('stops when the human carries woodInventoryCapacity', () => {
    const { world, human, tree } = choppingWorld(4)
    world.config.actions.woodInventoryCapacity = 2
    for (let i = 0; i < DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit * 2; i++) tick(world)
    expect(human.inventory.wood).toBe(2)
    expect(tree.amount).toBe(DEFAULT_CONFIG.woodCapacity - 2)
    expect(human.activity.kind).not.toBe('gather_wood')
  })

  it('takes nothing when already at woodInventoryCapacity', () => {
    const { world, human, tree } = choppingWorld(6)
    human.inventory.wood = world.config.actions.woodInventoryCapacity
    const before = tree.amount
    for (let i = 0; i < DEFAULT_CONFIG.actions.gatherWoodTicksPerUnit * 3; i++) tick(world)
    expect(human.inventory.wood).toBe(world.config.actions.woodInventoryCapacity)
    expect(tree.amount).toBe(before)
    expect(human.activity.kind).not.toBe('gather_wood')
  })

  it('gives up at an empty tree and remembers it empty', () => {
    const { world, human, tree } = choppingWorld(5)
    tree.amount = 0
    const result = tick(world)
    expect(human.inventory.wood).toBe(0)
    expect(human.activity.kind).not.toBe('gather_wood')
    expect(human.memory.places[tree.id]?.lastKnownAmount).toBe(0)
    expect(result.events.some((e) => e.type === 'human.found_empty' && e.actors[0] === human.id)).toBe(true)
  })

  it('a world created today starts every human with no wood', () => {
    for (const human of Object.values(createWorld({ seed: 6 }).humans)) {
      expect(human.inventory.wood).toBe(0)
    }
  })
})

describe('seeing and remembering trees (T-030a)', () => {
  it('remembers a tree in view as a place, with no discovery event or experience', () => {
    const world = createWorld({ seed: 7 })
    const human = Object.values(world.humans)[0]!
    const tree = firstTree(world)
    human.position = { ...tree.pos }
    const { events } = tick(world)
    const place = human.memory.places[tree.id]
    expect(place).toMatchObject({ kind: 'tree', pos: tree.pos, lastSeenTick: world.tick, lastKnownAmount: tree.amount })
    expect(getKnowledge(human).trees).toBeGreaterThanOrEqual(1)
    expect(human.memory.experiences.some((e) => e.type === 'discovered' && (e.what as string) === 'tree')).toBe(false)
    expect(events.some((e) => e.type === 'human.discovered' && (e.data.what as string) === 'tree')).toBe(false)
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
    percepts: { tiles: [], food: [], trees: [], shelters: [], humans: [] },
    memory,
    config: DEFAULT_CONFIG,
    tick,
    rng: createRng(1),
  }
}

function addTree(memory: Memory, id: string, pos: TilePos, amount: number, lastSeenTick = 90): void {
  memory.places[id] = { kind: 'tree', pos, lastSeenTick, lastKnownAmount: amount }
}

describe('planning to gather wood (T-030a)', () => {
  it('walks to the nearest known tree that has wood', () => {
    const memory = corridor()
    addTree(memory, 'tree-1', { x: 15, y: 50 }, 2)
    addTree(memory, 'tree-2', { x: 5, y: 50 }, 0)
    addTree(memory, 'tree-3', { x: 10, y: 50 }, 1)
    const plan = gatherWoodPlan(input(memory))!
    expect(plan.kind).toBe('gather_wood')
    expect(plan.targetId).toBe('tree-3')
    expect(plan.target).toEqual({ x: 10, y: 50 })
  })

  it('checks an empty tree again after woodRegrowTicks', () => {
    const memory = corridor()
    addTree(memory, 'tree-2', { x: 5, y: 50 }, 0, 0)
    expect(treeRoute(input(memory, 0, DEFAULT_CONFIG.woodRegrowTicks - 1))).toBeNull()
    expect(treeRoute(input(memory, 0, DEFAULT_CONFIG.woodRegrowTicks))?.id).toBe('tree-2')
  })

  it('does nothing when no tree is known or the human carries all it can', () => {
    expect(gatherWoodPlan(input(corridor()))).toBeNull()
    const memory = corridor()
    addTree(memory, 'tree-1', { x: 5, y: 50 }, 3)
    expect(gatherWoodPlan(input(memory, DEFAULT_CONFIG.actions.woodInventoryCapacity))).toBeNull()
  })

  // Only building asks for wood (T-030b), and with 3 humans and shelterCapacity 3 the shelter is
  // never full, so nobody wants to build in the default world.
  it('is not chosen by the AI in the default world: no human gathers wood in a long run', () => {
    const world = createWorld({ seed: 11 })
    for (let i = 0; i < 3000; i++) {
      tick(world)
      for (const human of Object.values(world.humans)) {
        expect(human.activity.kind).not.toBe('gather_wood')
        expect(human.inventory.wood).toBe(0)
      }
    }
    // Trees are seen and remembered all the same.
    const remembered = Object.values(world.humans).some((human) => getKnowledge(human).trees > 0)
    expect(remembered).toBe(true)
  })
})
