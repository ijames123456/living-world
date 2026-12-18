import { createRng, deriveSeed, type RngState } from '../../shared/rng/rng'
import { toIndex, type TilePos } from '../../shared/utils/grid'
import { createHumans } from '../human/createHumans'
import { addFounders } from '../human/population'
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
import { placeWolves } from '../world/wolves'
import { stampBush } from '../world/bushes'
import { stampShelter } from '../world/shelters'
import { ensureReachable, reachableFrom } from '../world/validate'
import { DEFAULT_CONFIG, hasSolidBushes, hasSolidShelters, hasStartingShelter, validateConfig, type SimConfig } from './config'
import type { TileMap, WorldState } from './types'

export interface WorldConfig {
  seed: number
  sim?: SimConfig
}

/**
 * The base that lakes, groves and reachability are placed around: the starting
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

/** Tiles no solid bush may take: the starting shelter and its ring, or the base tile (D-082). */
function aroundBase(map: TileMap, config: SimConfig, base: TilePos): Set<number> {
  const blocked = new Set<number>()
  if (!hasStartingShelter(config)) return blocked.add(toIndex(map, base))
  const half = Math.floor(config.shelterSize / 2)
  blockArea(blocked, map, { pos: { x: base.x - half, y: base.y - half }, size: config.shelterSize }, 1)
  return blocked
}

export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
  validateConfig(config)
  const map = generateTerrain(seed, config)
  const layout = createRng(deriveSeed(seed, 'layout'))
  const base = placeBase(layout, map, config)
  const lakes = placeLakes(layout, map, config, base)
  const centres = lakes.map((lake) => lake.centre)
  const keepClear = hasSolidBushes(config) ? aroundBase(map, config, base) : undefined
  const bushes = placeGroves(layout, map, config, base, centres, keepClear).flat()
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
    creator: { records: [], nextSeq: 1, since: 0 },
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
      builderId: null,
      level: 0,
    }
    // Solid (D-080): the cleared room round the shelter keeps its ring and entry tile grass.
    if (hasSolidShelters(config)) stampShelter(map, world.structures[shelterId])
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
    // Stamped after spawns and reachability, which the ring of grass round each bush preserves.
    if (hasSolidBushes(config)) stampBush(map, pos)
  }
  const founders = createHumans(seed, config, spawnPoints, () => newId('human'))
  for (const human of founders) {
    // With no shelter to gather at, the birthplace is home for everyone (D-066).
    if (!hasStartingShelter(config)) human.memory.origin = { ...human.position }
    world.humans[human.id] = human
  }
  if (config.population) addFounders(world, config.population, founders)
  if (config.animals.enabled) placeAnimals(world, reached, animalBlocked(world))
  // After the deer, from their own stream, so the deer are those of a world without wolves.
  if (config.wolves) placeWolves(world, config.wolves, reached, animalBlocked(world))
  return world
}

/** Tiles no animal starts on: shelters and bushes. Deer (T-031c) and wolves (T-043 C4) share it. */
function animalBlocked(world: WorldState): Set<number> {
  const { map } = world
  const blocked = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 0)
  for (const resource of listResources(world)) {
    if (resource.kind === 'food') blocked.add(toIndex(map, resource.pos))
  }
  return blocked
}
