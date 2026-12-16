import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { resourceSystem } from '../../src/simulation/engine/systems/resources'
import type { WorldState } from '../../src/simulation/engine/types'
import { chopTree, woodLeft } from '../../src/simulation/world/trees'

function firstTile(world: WorldState, tile: 'tree' | 'grass'): number {
  return world.map.tiles.indexOf(tile)
}

describe('choppable tree tiles (D-073)', () => {
  it('a world has no wood tree resources: wood lives in the tree tiles', () => {
    const world = createWorld({ seed: 3 })
    expect(Object.values(world.resources).every((r) => r.kind === 'food' || r.kind === 'water')).toBe(true)
    expect(world.treeWood).toBeUndefined()
    expect(world.map.tiles).toContain('tree')
  })

  it('a tree holds woodPerTree until chopped; other tiles hold none', () => {
    const world = createWorld({ seed: 3 })
    expect(woodLeft(world, firstTile(world, 'tree'))).toBe(DEFAULT_CONFIG.woodPerTree)
    expect(woodLeft(world, firstTile(world, 'grass'))).toBe(0)
  })

  it('keeps partial wood in treeWood and fells the tree on the last chop', () => {
    const world = createWorld({ seed: 3 })
    const index = firstTile(world, 'tree')
    const key = String(index)
    expect(chopTree(world, index)).toBe(false)
    expect(world.treeWood).toEqual({ [key]: 2 })
    expect(woodLeft(world, index)).toBe(2)
    expect(chopTree(world, index)).toBe(false)
    expect(world.treeWood).toEqual({ [key]: 1 })
    expect(chopTree(world, index)).toBe(true)
    expect(world.map.tiles[index]).toBe('grass')
    expect(world.treeWood).toEqual({})
    expect(woodLeft(world, index)).toBe(0)
  })

  it('fells a one-wood tree at once without writing treeWood', () => {
    const world = createWorld({ seed: 3, sim: { ...DEFAULT_CONFIG, woodPerTree: 1 } })
    const index = firstTile(world, 'tree')
    expect(chopTree(world, index)).toBe(true)
    expect(world.map.tiles[index]).toBe('grass')
    expect(world.treeWood).toBeUndefined()
  })

  it('a felled tree never grows back', () => {
    const world = createWorld({ seed: 3, sim: { ...DEFAULT_CONFIG, woodPerTree: 1 } })
    const index = firstTile(world, 'tree')
    chopTree(world, index)
    for (let i = 0; i < 5000; i++) resourceSystem(world)
    expect(world.map.tiles[index]).toBe('grass')
  })

  it.each([0, -1, 1.5, Number.NaN])('rejects woodPerTree %s', (woodPerTree) => {
    expect(() => createWorld({ seed: 1, sim: { ...DEFAULT_CONFIG, woodPerTree } })).toThrow(/woodPerTree/)
  })
})
