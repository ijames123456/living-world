import { createRng, deriveSeed } from '../../shared/rng/rng'
import { toIndex } from '../../shared/utils/grid'
import { createHumans } from '../human/createHumans'
import { placeGroves, placeLakes, placeShelter, placeSpawns, shoreOf } from '../world/structures'
import { generateTerrain } from '../world/terrain'
import { ensureReachable, reachableFrom } from '../world/validate'
import { DEFAULT_CONFIG, type SimConfig } from './config'
import type { WorldState } from './types'

export interface WorldConfig {
  seed: number
  sim?: SimConfig
}

export function createWorld({ seed, sim = DEFAULT_CONFIG }: WorldConfig): WorldState {
  const config = structuredClone(sim)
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
  return world
}
