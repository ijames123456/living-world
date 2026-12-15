import { describe, expect, it } from 'vitest'
import { compareStrings } from '../../src/shared/utils/compare'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { resourceSystem } from '../../src/simulation/engine/systems/resources'
import type { FoodNode, TreeNode, WorldState } from '../../src/simulation/engine/types'
import { contains } from '../../src/simulation/world/structures'
import { reachableFrom } from '../../src/simulation/world/validate'

function trees(world: WorldState): TreeNode[] {
  return Object.values(world.resources).filter((r): r is TreeNode => r.kind === 'tree')
}

function bushes(world: WorldState): FoodNode[] {
  return Object.values(world.resources).filter((r): r is FoodNode => r.kind === 'food')
}

describe('wood trees (T-030a)', () => {
  it.each([1, 2, 3, 42])('seed %i places treeCount full trees on free, reachable grass', (seed) => {
    const world = createWorld({ seed })
    const { map } = world
    const list = trees(world)
    expect(list).toHaveLength(DEFAULT_CONFIG.treeCount)

    const shelter = Object.values(world.structures)[0]!
    const half = Math.floor(shelter.size / 2)
    const reached = reachableFrom(map, { x: shelter.pos.x + half, y: shelter.pos.y + half })
    const spawns = new Set(world.spawnPoints.map((pos) => toIndex(map, pos)))
    const bushTiles = new Set(bushes(world).map((bush) => toIndex(map, bush.pos)))
    const seen = new Set<number>()
    for (const tree of list) {
      const index = toIndex(map, tree.pos)
      expect(map.tiles[index]).toBe('grass')
      expect(reached[index]).toBe(true)
      expect(contains(shelter, tree.pos)).toBe(false)
      expect(spawns.has(index)).toBe(false)
      expect(bushTiles.has(index)).toBe(false)
      expect(seen.has(index)).toBe(false)
      seen.add(index)
      expect(tree.amount).toBe(DEFAULT_CONFIG.woodCapacity)
      expect(tree.capacity).toBe(DEFAULT_CONFIG.woodCapacity)
      expect(tree.regrowProgress).toBe(0)
    }
  })

  it('puts treeNearCount trees near the shelter, most of them at a forest edge', () => {
    const world = createWorld({ seed: 4 })
    const { map } = world
    const shelter = Object.values(world.structures)[0]!
    const half = Math.floor(shelter.size / 2)
    const home = { x: shelter.pos.x + half, y: shelter.pos.y + half }
    const near = trees(world).filter((tree) => distance(tree.pos, home) <= DEFAULT_CONFIG.treeNearDistance)
    expect(near.length).toBeGreaterThanOrEqual(DEFAULT_CONFIG.treeNearCount)
    const atEdge = trees(world).filter(({ pos }) =>
      [
        { x: pos.x + 1, y: pos.y },
        { x: pos.x - 1, y: pos.y },
        { x: pos.x, y: pos.y + 1 },
        { x: pos.x, y: pos.y - 1 },
      ].some((next) => map.tiles[toIndex(map, next)] === 'tree'),
    )
    expect(atEdge.length).toBeGreaterThan(DEFAULT_CONFIG.treeCount / 2)
  })

  it('is the same for the same seed and has its own ids', () => {
    const a = createWorld({ seed: 9 })
    const b = createWorld({ seed: 9 })
    expect(trees(a)).toEqual(trees(b))
    expect(trees(a).map((tree) => tree.id).sort(compareStrings)).toEqual(
      Array.from({ length: DEFAULT_CONFIG.treeCount }, (_, i) => `tree-${i + 1}`).sort(compareStrings),
    )
  })

  it('leaves the map, ids, humans and random streams as they were without trees', () => {
    const withTrees = createWorld({ seed: 5 })
    const without = createWorld({ seed: 5, sim: { ...DEFAULT_CONFIG, treeCount: 0 } })
    expect(trees(without)).toHaveLength(0)
    expect(withTrees.map).toEqual(without.map)
    expect(withTrees.nextId).toBe(without.nextId)
    expect(withTrees.rng).toEqual(without.rng)
    expect(withTrees.humans).toEqual(without.humans)
    expect(bushes(withTrees)).toEqual(bushes(without))
  })

  it('regrows one unit per woodRegrowTicks, apart from food', () => {
    const world = createWorld({ seed: 2 })
    world.config.woodRegrowTicks = 10
    world.config.foodRegrowTicks = 4
    const tree = trees(world)[0]!
    const bush = bushes(world)[0]!
    tree.amount = 0
    bush.amount = 0
    for (let i = 0; i < 9; i++) resourceSystem(world)
    expect(tree.amount).toBe(0)
    expect(bush.amount).toBe(2)
    resourceSystem(world)
    expect(tree.amount).toBe(1)
    expect(tree.regrowProgress).toBe(0)
    for (let i = 0; i < 100; i++) resourceSystem(world)
    expect(tree.amount).toBe(tree.capacity)
    expect(tree.regrowProgress).toBe(0)
  })
})
