import { createRng, deriveSeed } from '../../shared/rng/rng'
import { neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import { createHumans } from '../human/createHumans'
import { placeGroves, placeLake, placeShelter, placeSpawns } from '../world/structures'
import { generateTerrain } from '../world/terrain'
import { ensureReachable, reachableFrom } from '../world/validate'
import { DEFAULT_CONFIG, type SimConfig } from './config'
import type { TileMap, WorldState } from './types'

export interface WorldConfig {
  seed: number
  sim?: SimConfig
}

function shoreTiles(map: TileMap): TilePos[] {
  const shore: TilePos[] = []
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (map.tiles[toIndex(map, { x, y })] !== 'grass') continue
      if (neighbors4(map, { x, y }).some((n) => map.tiles[toIndex(map, n)] === 'water')) {
        shore.push({ x, y })
      }
    }
  }
  return shore
}

export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
  const map = generateTerrain(seed, config)
  const layout = createRng(deriveSeed(seed, 'layout'))
  const shelter = placeShelter(layout, map, config)
  const lake = placeLake(layout, map, config, shelter)
  const bushes = placeGroves(layout, map, config, shelter, lake).flat()
  const spawnPoints = placeSpawns(layout, config, shelter)

  const shore = shoreTiles(map)
  ensureReachable(map, shelter, [...spawnPoints, ...bushes, shore[0]!])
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

  const waterId = newId('water')
  world.resources[waterId] = {
    id: waterId,
    kind: 'water',
    pos: lake,
    accessTiles: shore.filter((pos) => reached[toIndex(map, pos)]),
  }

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
  return world
}
