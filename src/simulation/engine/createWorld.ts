import { createRng, deriveSeed, type RngState } from '../../shared/rng/rng'
import { toIndex, type TilePos } from '../../shared/utils/grid'
import { createHumans } from '../human/createHumans'
import { listResources, listStructures } from '../selectors'
import {
  blockArea,
  placeGroves,
  placeLakes,
  placeShelter,
  placeSpawns,
  placeSpawnCluster,
  shoreOf,
  worldAnchor,
} from '../world/structures'
import { clearArea, generateTerrain } from '../world/terrain'
import { placeAnimals } from '../world/animals'
import { placeTrees } from '../world/trees'
import { ensureReachable, reachableFrom } from '../world/validate'
import { DEFAULT_CONFIG, hasStartingShelter, validateConfig, type SimConfig } from './config'
import type { TileMap, WorldState } from './types'

export interface WorldConfig {
  seed: number
  sim?: SimConfig
}

/**
 * The base that lakes, groves, trees and reachability are placed around: the starting
 * shelter's centre, or the map centre in a world without one (T-030c, D-063). The map centre
 * is made grass so that reachability can start there; it draws no random number.
 */
function placeBase(layout: RngState, map: TileMap, config: SimConfig): TilePos {
  if (hasStartingShelter(config)) return placeShelter(layout, map, config)
  const anchor = worldAnchor(map)
  clearArea(map, anchor, 0)
  return anchor
}

/**
 * Spawn tiles and the reach map. With a starting shelter, humans spawn just outside it and
 * the layout stream picks them, as before T-030c. Without one, they spawn together at a random
 * place on the reachable grass (D-065), from their own stream (`deriveSeed(seed, 'spawns')`), once every bush and
 * lake shore has been made reachable.
 */
function placeHumansAndReach(
  seed: number,
  layout: RngState,
  map: TileMap,
  config: SimConfig,
  base: TilePos,
  bushes: TilePos[],
  shores: TilePos[][],
): { spawnPoints: TilePos[]; reached: boolean[] } {
  const firstShores = shores.map((shore) => shore[0]!)
  let spawnPoints: TilePos[]
  let reached: boolean[]
  if (hasStartingShelter(config)) {
    spawnPoints = placeSpawns(layout, config, map, base, bushes)
    ensureReachable(map, base, [...spawnPoints, ...bushes, ...firstShores])
    reached = reachableFrom(map, base)
  } else {
    ensureReachable(map, base, [...bushes, ...firstShores])
    reached = reachableFrom(map, base)
    const blocked = new Set(bushes.map((pos) => toIndex(map, pos)))
    const rng = createRng(deriveSeed(seed, 'spawns'))
    // Half the vision radius: any two humans start within sight of each other (D-065).
    const radius = Math.floor(config.visionRadius / 2)
    spawnPoints = placeSpawnCluster(rng, map, reached, blocked, { count: config.humanCount, radius })
  }
  if (spawnPoints.length < config.humanCount) {
    throw new Error(`Only ${spawnPoints.length} spawn tiles for ${config.humanCount} humans`)
  }
  return { spawnPoints, reached }
}

export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
  validateConfig(config)
  const map = generateTerrain(seed, config)
  const layout = createRng(deriveSeed(seed, 'layout'))
  const base = placeBase(layout, map, config)
  const lakes = placeLakes(layout, map, config, base)
  const centres = lakes.map((lake) => lake.centre)
  const bushes = placeGroves(layout, map, config, base, centres).flat()
  const shores = lakes.map((lake) => shoreOf(map, lake))
  const { spawnPoints, reached } = placeHumansAndReach(seed, layout, map, config, base, bushes, shores)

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

  if (hasStartingShelter(config)) {
    const half = Math.floor(config.shelterSize / 2)
    const shelterId = newId('shelter')
    world.structures[shelterId] = {
      id: shelterId,
      kind: 'shelter',
      pos: { x: base.x - half, y: base.y - half },
      size: config.shelterSize,
    }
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
    // With no shelter to gather at, the birthplace is home for everyone (D-066).
    if (!hasStartingShelter(config)) human.memory.origin = { ...human.position }
    world.humans[human.id] = human
  }
  addTrees(world)
  if (config.animals.enabled) addAnimals(world, reached)
  return world
}

/** Deer (T-031c) start away from shelters, bushes and trees. */
function addAnimals(world: WorldState, reached: readonly boolean[]): void {
  const { map } = world
  const blocked = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 0)
  for (const resource of listResources(world)) {
    if (resource.kind !== 'water') blocked.add(toIndex(map, resource.pos))
  }
  placeAnimals(world, reached, blocked)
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
  const home = treeHome(world, structures)
  if (!home || resources.some((resource) => resource.kind === 'tree')) return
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

/**
 * Where the near trees go: the map centre in a world without a starting shelter, otherwise
 * the starting shelter's centre. That shelter is `shelter-1`, the first structure in id order
 * (built ones get larger ids from `nextId`); a world that should have one but has none gets
 * no trees.
 */
function treeHome(world: WorldState, structures: readonly { pos: TilePos; size: number }[]): TilePos | null {
  if (!hasStartingShelter(world.config)) return worldAnchor(world.map)
  const shelter = structures[0]
  if (!shelter) return null
  const half = Math.floor(shelter.size / 2)
  return { x: shelter.pos.x + half, y: shelter.pos.y + half }
}
