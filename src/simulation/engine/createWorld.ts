import { createRng, deriveSeed } from '../../shared/rng/rng'
import { toIndex } from '../../shared/utils/grid'
import { createHumans } from '../human/createHumans'
import { listResources, listStructures } from '../selectors'
import { placeGroves, placeLakes, placeShelter, placeSpawns, shoreOf } from '../world/structures'
import { generateTerrain } from '../world/terrain'
import { placeTrees } from '../world/trees'
import { ensureReachable, reachableFrom } from '../world/validate'
import { DEFAULT_CONFIG, validateConfig, type SimConfig } from './config'
import type { WorldState } from './types'

export interface WorldConfig {
  seed: number
  sim?: SimConfig
}

export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
  validateConfig(config)
  const map = generateTerrain(seed, config)
  const layout = createRng(deriveSeed(seed, 'layout'))
  const shelter = placeShelter(layout, map, config)
  const lakes = placeLakes(layout, map, config, shelter)
  const centres = lakes.map((lake) => lake.centre)
  const bushes = placeGroves(layout, map, config, shelter, centres).flat()
  const spawnPoints = placeSpawns(layout, config, map, shelter, bushes)
  if (spawnPoints.length < config.humanCount) {
    throw new Error(`Only ${spawnPoints.length} spawn tiles for ${config.humanCount} humans`)
  }

  const shores = lakes.map((lake) => shoreOf(map, lake))
  ensureReachable(map, shelter, [...spawnPoints, ...bushes, ...shores.map((shore) => shore[0]!)])
  const reached = reachableFrom(map, shelter)

  const world: WorldState = {
    version: 1,
    seed,
    rng: createRng(deriveSeed(seed, 'simulation')),
    tick: 0,
    config,
    map,
    resources: {},
    structures: {},
    spawnPoints,
    humans: {},
    nextId: 1,
  }
  const newId = (prefix: string) => `${prefix}-${world.nextId++}`

  const half = Math.floor(config.shelterSize / 2)
  const shelterId = newId('shelter')
  world.structures[shelterId] = {
    id: shelterId,
    kind: 'shelter',
    pos: { x: shelter.x - half, y: shelter.y - half },
    size: config.shelterSize,
  }

  lakes.forEach((lake, i) => {
    const id = newId('water')
    world.resources[id] = {
      id,
      kind: 'water',
      pos: lake.centre,
      accessTiles: shores[i]!.filter((pos) => reached[toIndex(map, pos)]),
    }
  })

  for (const pos of bushes) {
    const id = newId('food')
    world.resources[id] = {
      id,
      kind: 'food',
      pos,
      amount: config.foodCapacity,
      capacity: config.foodCapacity,
      regrowProgress: 0,
    }
  }
  for (const human of createHumans(seed, config, spawnPoints, () => newId('human'))) {
    world.humans[human.id] = human
  }
  addTrees(world)
  return world
}

/**
 * Adds the wood trees (T-030a) to a world that has none, also to one loaded from an older
 * save. Runs after everything else and uses its own random stream. Tree ids have their own
 * counter (`tree-1`, `tree-2`, ...) and do not take from `nextId`, so the ids, map and random
 * streams of everything else stay as they were before trees existed.
 */
export function addTrees(world: WorldState): void {
  const resources = listResources(world)
  const structures = listStructures(world)
  const shelter = structures[0]
  if (!shelter || resources.some((resource) => resource.kind === 'tree')) return
  const { map, config } = world
  const blocked = new Set<number>()
  for (const { pos, size } of structures) {
    for (let y = pos.y; y < pos.y + size; y++) {
      for (let x = pos.x; x < pos.x + size; x++) blocked.add(toIndex(map, { x, y }))
    }
  }
  for (const pos of world.spawnPoints) blocked.add(toIndex(map, pos))
  for (const resource of resources) {
    if (resource.kind === 'food') blocked.add(toIndex(map, resource.pos))
  }
  const half = Math.floor(shelter.size / 2)
  const home = { x: shelter.pos.x + half, y: shelter.pos.y + half }
  const placement = {
    count: config.treeCount,
    nearCount: config.treeNearCount,
    nearDistance: config.treeNearDistance,
    home,
  }
  const tiles = placeTrees(world.seed, map, reachableFrom(map, home), blocked, placement)
  tiles.forEach((pos, i) => {
    const id = `tree-${i + 1}`
    world.resources[id] = {
      id,
      kind: 'tree',
      pos,
      amount: config.woodCapacity,
      capacity: config.woodCapacity,
      regrowProgress: 0,
    }
  })
}
