import { describe, expect, it } from 'vitest'
import { distance, toIndex } from '../../src/shared/utils/grid'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { TileMap } from '../../src/simulation/engine/types'
import { ensureReachable, reachableFrom } from '../../src/simulation/world/validate'

describe('createWorld', () => {
  it('is identical for the same seed and differs for another', () => {
    const a = JSON.stringify(createWorld({ seed: 42 }))
    expect(JSON.stringify(createWorld({ seed: 42 }))).toBe(a)
    expect(createWorld({ seed: 43 }).map.tiles).not.toEqual(createWorld({ seed: 42 }).map.tiles)
  })

  it('survives a JSON round trip', () => {
    const world = createWorld({ seed: 5 })
    expect(JSON.parse(JSON.stringify(world))).toEqual(world)
  })

  it('makes a valid world for 200 seeds', () => {
    for (let seed = 0; seed < 200; seed++) {
      const world = createWorld({ seed })
      const { map, config } = world
      const shelter = Object.values(world.structures)[0]!
      const resources = Object.values(world.resources)
      const food = resources.filter((r) => r.kind === 'food')
      const water = resources.filter((r) => r.kind === 'water')
      const reached = reachableFrom(map, shelter.pos)
      const where = `seed ${seed}`
      const centre = { x: shelter.pos.x + 1, y: shelter.pos.y + 1 }

      expect(map.tiles.length, where).toBe(256 * 256)
      expect(water.length, where).toBe(config.lake.count)
      for (const lake of water) expect(lake.accessTiles.length, where).toBeGreaterThan(0)
      expect(distance(map, water[0]!.pos, centre), where).toBeLessThanOrEqual(
        config.lake.maxShelterDistance + 1,
      )
      expect(food.length, where).toBeGreaterThanOrEqual(
        config.groves.count * config.groves.minBushes,
      )
      const nearFood = food.filter(
        (f) => distance(map, f.pos, centre) <= config.groves.maxNearDistance + config.groves.radius + 1,
      )
      expect(nearFood.length, where).toBeGreaterThanOrEqual(
        config.groves.nearCount * config.groves.minBushes,
      )
      expect(new Set(food.map((f) => toIndex(map, f.pos))).size, where).toBe(food.length)
      expect(world.spawnPoints.length, where).toBe(3)

      const targets = [
        ...world.spawnPoints,
        ...food.map((f) => f.pos),
        ...water.flatMap((w) => w.accessTiles),
      ]
      for (const pos of targets) {
        expect(reached[toIndex(map, pos)], `${where} at ${pos.x},${pos.y}`).toBe(true)
      }
      for (const bush of food) {
        expect(distance(map, bush.pos, centre), where).toBeGreaterThan(1)
      }
      expect(Object.values(world.humans).length, where).toBe(3)
      for (const spawn of world.spawnPoints) {
        expect(distance(map, spawn, centre), where).toBeLessThanOrEqual(3)
      }
    }
  })
})

describe('ensureReachable', () => {
  const wall = (tile: 'tree' | 'water'): TileMap => ({
    width: 3,
    height: 1,
    tiles: ['grass', tile, 'grass'],
    wrap: false,
  })

  it('carves through trees', () => {
    const map = wall('tree')
    ensureReachable(map, { x: 0, y: 0 }, [{ x: 2, y: 0 }])
    expect(map.tiles).toEqual(['grass', 'grass', 'grass'])
  })

  it('never carves through water', () => {
    const map = wall('water')
    expect(() => ensureReachable(map, { x: 0, y: 0 }, [{ x: 2, y: 0 }])).toThrow('No route')
    expect(map.tiles[1]).toBe('water')
  })
})
