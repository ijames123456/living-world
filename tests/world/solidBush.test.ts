import { describe, expect, it } from 'vitest'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import { applyCommands, validateCommand } from '../../src/simulation/engine/commands'
import { DEFAULT_CONFIG, POPULATION_CONFIG, validateConfig, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { FoodNode, WorldState } from '../../src/simulation/engine/types'
import { listHumans, listResources } from '../../src/simulation/selectors'
import { bushFits } from '../../src/simulation/world/bushes'
import { ringOf } from '../../src/simulation/world/shelters'

function solidWorld(seed: number, change: (sim: SimConfig) => void = () => {}): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.solidBushes = true
  change(sim)
  return createWorld({ seed, sim })
}

function bushesOf(world: WorldState): FoodNode[] {
  return listResources(world).filter((r): r is FoodNode => r.kind === 'food')
}

/** Every bush stands on a `bush` tile with grass on all eight tiles round it. */
function expectBushesApart(world: WorldState): void {
  const { map } = world
  expect(bushesOf(world).length).toBeGreaterThan(0)
  for (const bush of bushesOf(world)) {
    expect(map.tiles[toIndex(map, bush.pos)]).toBe('bush')
    for (const tile of ringOf(map, { pos: bush.pos, size: 1 })) expect(map.tiles[toIndex(map, tile!)]).toBe('grass')
  }
}

describe('solidBushes flag (D-082)', () => {
  it('is off by default and rejects a value that is not a boolean', () => {
    expect(DEFAULT_CONFIG.solidBushes).toBeUndefined()
    expect(createWorld({ seed: 3 }).map.tiles).not.toContain('bush')
    const bad = { ...DEFAULT_CONFIG, solidBushes: 'yes' } as unknown as SimConfig
    expect(() => validateConfig(bad)).toThrow(/solidBushes must be a boolean/)
  })

  it('keeps grass all round every bush, with and without a starting shelter', () => {
    for (let seed = 1; seed <= 20; seed++) {
      expectBushesApart(solidWorld(seed))
      expectBushesApart(solidWorld(seed, (sim) => (sim.startingShelter = false)))
      expectBushesApart(solidWorld(seed, (sim) => (sim.solidShelters = true)))
    }
  })

  it('clears trees and rock round a bush instead of losing the bush', () => {
    let solid = 0
    let plain = 0
    for (let seed = 1; seed <= 20; seed++) {
      solid += bushesOf(solidWorld(seed)).length
      plain += bushesOf(createWorld({ seed })).length
    }
    expect(solid).toBeGreaterThanOrEqual(plain * 0.95)
  })

  it('needs grass on all nine tiles', () => {
    const grid = { width: 3, height: 3 }
    const tiles = Array.from({ length: 9 }, () => 'grass' as const)
    expect(bushFits(grid, tiles, { x: 1, y: 1 })).toBe(true)
    expect(bushFits(grid, tiles, { x: 0, y: 0 })).toBe(false)
    expect(bushFits(grid, ['bush', ...tiles.slice(1)], { x: 1, y: 1 })).toBe(false)
  })
})

/** The first tile where `place_food` answers `error`. */
function tileAnswering(world: WorldState, error: string | null): TilePos {
  for (let y = 0; y < world.map.height; y++) {
    for (let x = 0; x < world.map.width; x++) {
      const answer = validateCommand(world, { type: 'place_food', pos: { x, y }, amount: 1 })
      if (answer === error) return { x, y }
    }
  }
  throw new Error(`No tile answers ${error}`)
}

describe('place_food with solid bushes (D-082)', () => {
  it('stamps a bush tile', () => {
    const world = solidWorld(2)
    const pos = tileAnswering(world, null)
    expect(applyCommands(world, [{ type: 'place_food', pos, amount: 1 }], [])).toBe(1)
    expect(world.map.tiles[toIndex(world.map, pos)]).toBe('bush')
    expectBushesApart(world)
  })

  it('refuses a tile beside a bush', () => {
    const world = solidWorld(2)
    const { pos } = bushesOf(world)[0]!
    const beside = { x: pos.x + 1, y: pos.y }
    expect(validateCommand(world, { type: 'place_food', pos: beside, amount: 1 })).toMatch(/bush_crowded|outside_base/)
  })

  it('refuses a tile someone stands on', () => {
    const world = solidWorld(2)
    const human = listHumans(world)[0]!
    human.position = tileAnswering(world, null)
    expect(validateCommand(world, { type: 'place_food', pos: human.position, amount: 1 })).toBe('someone_there')
  })

  it('refuses a tile a wolf stands on (T-043 C4)', () => {
    const world = solidWorld(2, (sim) => {
      sim.population = structuredClone(POPULATION_CONFIG)
      sim.wolves = structuredClone(WOLF_CONFIG)
    })
    const free = tileAnswering(world, null)
    world.wolves = { 'wolf-1': { id: 'wolf-1', pos: { ...free }, satedUntil: 0 } }
    expect(validateCommand(world, { type: 'place_food', pos: free, amount: 1 })).toBe('someone_there')
    delete world.wolves!['wolf-1']
    expect(validateCommand(world, { type: 'place_food', pos: free, amount: 1 })).toBeNull()
  })
})

describe('solid bushes in saves (D-082)', () => {
  it('keeps the flag and the bush tiles', () => {
    const world = solidWorld(4)
    const loaded = restoreWorld({ schema: SAVE_SCHEMA, world: structuredClone(world) })!
    expect(loaded.config.solidBushes).toBe(true)
    expect(loaded).toEqual(world)
  })

  it('loads a schema 15 save with bushes not solid', () => {
    const loaded = restoreWorld({ schema: 15, world: createWorld({ seed: 4 }) })!
    expect(loaded.config.solidBushes).toBeUndefined()
    expect(loaded.map.tiles).not.toContain('bush')
  })
})
