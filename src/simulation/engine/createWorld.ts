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
  type Lake,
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
 *
 * @param layout - Layout stream, drawn from only with a starting shelter.
 * @param map - The map; the ground at the base is cleared.
 * @param config - The sim config.
 * @returns The base tile.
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
 *
 * @param seed - The world seed.
 * @param layout - Layout stream, drawn from only with a starting shelter.
 * @param map - The map; paths are carved in it so that targets are reachable.
 * @param config - The sim config.
 * @param base - The tile reachability starts from.
 * @param bushes - Bush tiles.
 * @param shores - Shore tiles of each lake; the first of each is made reachable.
 * @returns The spawn tiles and, by tile index, what is reachable from the base.
 * @throws Error when there are fewer spawn tiles than humans.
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

/**
 * Tiles no solid bush may take: the starting shelter and its ring, or the base tile (D-082).
 *
 * @param map - The map.
 * @param config - The sim config.
 * @param base - The base tile.
 * @returns A new set of tile indexes.
 */
function aroundBase(map: TileMap, config: SimConfig, base: TilePos): Set<number> {
  const blocked = new Set<number>()
  if (!hasStartingShelter(config)) return blocked.add(toIndex(map, base))
  const half = Math.floor(config.shelterSize / 2)
  blockArea(blocked, map, { pos: { x: base.x - half, y: base.y - half }, size: config.shelterSize }, 1)
  return blocked
}

/** Everything placed on the map before the world state exists. */
interface Layout {
  map: TileMap
  base: TilePos
  lakes: Lake[]
  /** Shore tiles of each lake, in the order of `lakes`. */
  shores: TilePos[][]
  bushes: TilePos[]
  spawnPoints: TilePos[]
  /** Tiles that can be walked to from the base, by tile index. */
  reached: boolean[]
}

/**
 * Makes the terrain and places the base, lakes, bushes and spawn tiles on it. The `layout` stream
 * is drawn in that order, so changing the order changes every world.
 *
 * @param seed - The world seed.
 * @param config - A checked config.
 * @returns The map and the places on it; nothing has an id yet.
 * @throws Error when the map has fewer spawn tiles than humans.
 */
function generateLayout(seed: number, config: SimConfig): Layout {
  const map = generateTerrain(seed, config)
  const layout = createRng(deriveSeed(seed, 'layout'))
  const base = placeBase(layout, map, config)
  const lakes = placeLakes(layout, map, config, base)
  const centres = lakes.map((lake) => lake.centre)
  const keepClear = hasSolidBushes(config) ? aroundBase(map, config, base) : undefined
  const bushes = placeGroves(layout, map, config, base, centres, keepClear).flat()
  const shores = lakes.map((lake) => shoreOf(map, lake))
  const { spawnPoints, reached } = placeHumansAndReach(seed, layout, map, config, base, bushes, shores)
  return { map, base, lakes, shores, bushes, spawnPoints, reached }
}

/**
 * Gives out the next id of a world.
 *
 * @param world - The world; its `nextId` goes up by one.
 * @param prefix - What the id is for, such as `food`.
 * @returns The id, such as `food-12`.
 */
function takeId(world: WorldState, prefix: string): string {
  return `${prefix}-${world.nextId++}`
}

/**
 * Adds the starting shelter, or nothing in a world without one.
 *
 * @param world - The world being made; its map changes when shelters are solid.
 * @param base - The centre of the shelter.
 */
function addShelter(world: WorldState, base: TilePos): void {
  const { config, map } = world
  if (!hasStartingShelter(config)) return
  const half = Math.floor(config.shelterSize / 2)
  const shelterId = takeId(world, 'shelter')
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

/**
 * Adds one water resource per lake.
 *
 * @param world - The world being made.
 * @param layout - The lakes, their shores and the reach map; only reached shore tiles give access.
 */
function addWater(world: WorldState, { lakes, shores, reached }: Layout): void {
  lakes.forEach((lake, i) => {
    const id = takeId(world, 'water')
    world.resources[id] = {
      id,
      kind: 'water',
      pos: lake.centre,
      accessTiles: shores[i]!.filter((pos) => reached[toIndex(world.map, pos)]),
    }
  })
}

/**
 * Adds one full food bush per position.
 *
 * @param world - The world being made; its map changes when bushes are solid.
 * @param bushes - The bush tiles, in id order.
 */
function addBushes(world: WorldState, bushes: TilePos[]): void {
  const { config, map } = world
  for (const pos of bushes) {
    const id = takeId(world, 'food')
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
}

/**
 * Adds one human per spawn point and, when the feature is on, their sex and age.
 *
 * @param world - The world being made, with its spawn points set.
 */
function addHumans(world: WorldState): void {
  const { seed, config, spawnPoints } = world
  const founders = createHumans(seed, config, spawnPoints, () => takeId(world, 'human'))
  for (const human of founders) {
    // With no shelter to gather at, the birthplace is home for everyone (D-066).
    if (!hasStartingShelter(config)) human.memory.origin = { ...human.position }
    world.humans[human.id] = human
  }
  if (config.population) addFounders(world, config.population, founders)
}

/**
 * Adds the deer and the wolves that the config turns on.
 *
 * @param world - The world being made, with its shelters, bushes and humans placed.
 * @param reached - Tiles that can be walked to from the base, by tile index.
 */
function addAnimals(world: WorldState, reached: boolean[]): void {
  const { config } = world
  if (config.animals.enabled) placeAnimals(world, reached, animalBlocked(world))
  // After the deer, from their own stream, so the deer are those of a world without wolves.
  if (config.wolves) placeWolves(world, config.wolves, reached, animalBlocked(world))
}

/**
 * Makes a new world at tick 0. The same seed and config always give the same world, ids included:
 * ids go to the shelter, the water, the bushes and the humans, in that order.
 *
 * @param options - The world seed, and the config, `DEFAULT_CONFIG` when absent; it is copied.
 * @returns The new world.
 * @throws Error when the config cannot run or the map has fewer spawn tiles than humans.
 */
export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
  validateConfig(config)
  const layout = generateLayout(seed, config)

  const world: WorldState = {
    version: 1,
    seed,
    rng: createRng(deriveSeed(seed, 'simulation')),
    tick: 0,
    config,
    map: layout.map,
    resources: {},
    structures: {},
    spawnPoints: layout.spawnPoints,
    humans: {},
    nextId: 1,
    creator: { records: [], nextSeq: 1, since: 0 },
  }
  addShelter(world, layout.base)
  addWater(world, layout)
  addBushes(world, layout.bushes)
  addHumans(world)
  addAnimals(world, layout.reached)
  return world
}

/**
 * Tiles no animal starts on: shelters and bushes. Deer (T-031c) and wolves (T-043 C4) share it.
 *
 * @param world - The world with its shelters and bushes placed.
 * @returns A new set of tile indexes.
 */
function animalBlocked(world: WorldState): Set<number> {
  const { map } = world
  const blocked = new Set<number>()
  for (const structure of listStructures(world)) blockArea(blocked, map, structure, 0)
  for (const resource of listResources(world)) {
    if (resource.kind === 'food') blocked.add(toIndex(map, resource.pos))
  }
  return blocked
}
