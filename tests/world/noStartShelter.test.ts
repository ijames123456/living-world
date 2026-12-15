import { describe, expect, it } from 'vitest'
import { distance, neighbors4, toIndex, type TilePos } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG, hasStartingShelter, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { listHumans, listResources } from '../../src/simulation/selectors'
import { worldAnchor } from '../../src/simulation/world/structures'
import { reachableFrom } from '../../src/simulation/world/validate'

/** A world with no starting shelter (T-030c, D-063). */
function noShelterWorld(seed: number, change: (sim: SimConfig) => void = () => {}): WorldState {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.startingShelter = false
  change(sim)
  return createWorld({ seed, sim })
}

describe('startingShelter (T-030c)', () => {
  it('is true when the key is absent, so old saves and default worlds keep their shelter', () => {
    expect(DEFAULT_CONFIG.startingShelter).toBeUndefined()
    expect(hasStartingShelter(DEFAULT_CONFIG)).toBe(true)
    expect(hasStartingShelter({ ...DEFAULT_CONFIG, startingShelter: true })).toBe(true)
    expect(hasStartingShelter({ ...DEFAULT_CONFIG, startingShelter: false })).toBe(false)
  })

  it('true gives the same world as the key left out', () => {
    for (const seed of [1, 7]) {
      const plain = createWorld({ seed })
      const explicit = createWorld({ seed, sim: { ...DEFAULT_CONFIG, startingShelter: true } })
      expect(explicit.config.startingShelter).toBe(true)
      expect({ ...explicit, config: plain.config }).toEqual(plain)
    }
  })

  it('false is identical for the same seed and has no shelter', () => {
    const a = JSON.stringify(noShelterWorld(42))
    expect(JSON.stringify(noShelterWorld(42))).toBe(a)
    expect(noShelterWorld(42).structures).toEqual({})
    expect(noShelterWorld(43).spawnPoints).not.toEqual(noShelterWorld(42).spawnPoints)
  })

  it('spawns on distinct reachable grass that reaches every bush and a shore of every lake', () => {
    for (let seed = 0; seed < 60; seed++) {
      const world = noShelterWorld(seed)
      const { map } = world
      const where = `seed ${seed}`
      const reached = reachableFrom(map, world.spawnPoints[0]!)
      const spawnIndexes = world.spawnPoints.map((pos) => toIndex(map, pos))
      expect(new Set(spawnIndexes).size, where).toBe(world.config.humanCount)
      const bushes = new Set<number>()
      for (const resource of listResources(world)) {
        if (resource.kind === 'food') {
          bushes.add(toIndex(map, resource.pos))
          expect(reached[toIndex(map, resource.pos)], where).toBe(true)
        }
        if (resource.kind === 'water') {
          expect(resource.accessTiles.length, where).toBeGreaterThan(0)
          for (const tile of resource.accessTiles) expect(reached[toIndex(map, tile)], where).toBe(true)
        }
      }
      for (const index of spawnIndexes) {
        expect(map.tiles[index], where).toBe('grass')
        expect(reached[index], where).toBe(true)
        expect(bushes.has(index), where).toBe(false)
      }
      expect(listHumans(world).map((h) => h.position), where).toEqual(world.spawnPoints)
    }
  })

  it('spawns every human where it can see a place to drink (D-070)', () => {
    for (let seed = 0; seed < 60; seed++) {
      const world = noShelterWorld(seed, (sim) => (sim.humanCount = 6))
      const { map, config } = world
      const radius = config.visionRadius
      const inView = (a: TilePos, b: TilePos) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= radius * radius
      const drinking = listResources(world).flatMap((r) => (r.kind === 'water' ? r.accessTiles : []))
      for (const spawn of world.spawnPoints) {
        const seen = drinking.some(
          (tile) =>
            inView(spawn, tile) &&
            neighbors4(map, tile).some((n) => map.tiles[toIndex(map, n)] === 'water' && inView(spawn, n)),
        )
        expect(seen, `seed ${seed} ${spawn.x},${spawn.y}`).toBe(true)
      }
    }
  })

  it('spreads humans over the whole map, not around the centre', () => {
    const anchor = worldAnchor({ width: 256, height: 256 })
    let far = 0
    for (let seed = 0; seed < 20; seed++) {
      for (const spawn of noShelterWorld(seed).spawnPoints) if (distance(spawn, anchor) > 40) far++
    }
    // Uniform over 256 x 256, about 85% of spawns lie more than 40 tiles from the centre.
    expect(far).toBeGreaterThan(30)
  })

  it('places lakes, groves and trees around the map centre', () => {
    for (let seed = 0; seed < 20; seed++) {
      const world = noShelterWorld(seed)
      const { config } = world
      const anchor = worldAnchor(world.map)
      const resources = listResources(world)
      const water = resources.filter((r) => r.kind === 'water')
      const food = resources.filter((r) => r.kind === 'food')
      const trees = resources.filter((r) => r.kind === 'tree')
      expect(distance(water[0]!.pos, anchor)).toBeLessThanOrEqual(config.lake.maxShelterDistance + 1)
      const nearFood = food.filter((f) => distance(f.pos, anchor) <= config.groves.maxNearDistance + config.groves.radius + 1)
      expect(nearFood.length).toBeGreaterThanOrEqual(config.groves.nearCount * config.groves.minBushes)
      expect(trees).toHaveLength(config.treeCount)
      const nearTrees = trees.filter((t) => distance(t.pos, anchor) <= config.treeNearDistance)
      expect(nearTrees.length).toBeGreaterThanOrEqual(config.treeNearCount)
    }
  })

  it('works for 30 humans', () => {
    const world = noShelterWorld(3, (sim) => {
      sim.humanCount = 30
    })
    expect(new Set(world.spawnPoints.map((p) => toIndex(world.map, p))).size).toBe(30)
  })

  it('humans who know no shelter build their own, the same way for the same seed', { timeout: 60_000 }, () => {
    const run = () => {
      const world = noShelterWorld(1)
      const built: number[] = []
      for (let i = 0; i < 1500; i++) {
        for (const event of tick(world).events) if (event.type === 'structure.built') built.push(world.tick)
      }
      return { world, built }
    }
    const a = run()
    expect(a.built.length).toBeGreaterThan(0)
    expect(Object.keys(a.world.structures).length).toBeLessThanOrEqual(a.world.config.maxShelters)
    const b = run()
    expect(b.built).toEqual(a.built)
    expect(b.world).toEqual(a.world)
  })
})
