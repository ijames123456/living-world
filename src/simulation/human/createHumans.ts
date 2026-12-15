import { createRng, deriveSeed, nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import type { TilePos } from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { Archetype, Human, Traits } from '../engine/types'
import { createMemory } from '../memory/memory'
import { idle } from './activity'

const ARCHETYPES: Archetype[] = ['explorer', 'settler', 'social']

const BASE_TRAITS: Record<Archetype, Traits> = {
  explorer: { curiosity: 0.8, sociability: 0.4, diligence: 0.5, caution: 0.3 },
  settler: { curiosity: 0.3, sociability: 0.5, diligence: 0.8, caution: 0.7 },
  social: { curiosity: 0.5, sociability: 0.85, diligence: 0.4, caution: 0.5 },
}

const TRAIT_VARIATION = 0.15

const NAMES = ['Aren', 'Bryn', 'Cael', 'Dara', 'Eira', 'Finn', 'Galen', 'Hale', 'Ilse', 'Juno']
const COLOURS = [0xffd166, 0xffffff, 0xc77dff, 0x4cf0e0, 0xff9f1c]

/** Removes and returns a random element. */
function take<T>(rng: RngState, pool: T[]): T {
  return pool.splice(nextInt(rng, 0, pool.length - 1), 1)[0]!
}

function rollTraits(rng: RngState, base: Traits): Traits {
  const roll = (value: number) =>
    Math.min(1, Math.max(0, value + (nextFloat(rng) * 2 - 1) * TRAIT_VARIATION))
  return {
    curiosity: roll(base.curiosity),
    sociability: roll(base.sociability),
    diligence: roll(base.diligence),
    caution: roll(base.caution),
  }
}

export function createHumans(
  seed: number,
  config: SimConfig,
  spawnPoints: TilePos[],
  newId: () => string,
): Human[] {
  const rng = createRng(deriveSeed(seed, 'humans'))
  const names = [...NAMES]
  const colours = [...COLOURS]
  return spawnPoints.slice(0, config.humanCount).map((spawn, i) => {
    const archetype = ARCHETYPES[i % ARCHETYPES.length]!
    return {
      id: newId(),
      identity: {
        name: take(rng, names),
        archetype,
        appearance: { colour: take(rng, colours) },
      },
      personality: rollTraits(rng, BASE_TRAITS[archetype]),
      needs: {
        hunger: nextInt(rng, 70, 100),
        thirst: nextInt(rng, 70, 100),
        energy: nextInt(rng, 70, 100),
        social: nextInt(rng, 70, 100),
      },
      position: { ...spawn },
      inventory: { food: 0 },
      memory: createMemory(config.mapSize * config.mapSize),
      activity: idle(0),
      status: { critical: [], speedMultiplier: 1 },
    }
  })
}
