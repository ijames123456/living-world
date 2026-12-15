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

/** Hue step that keeps neighbouring humans apart however many there are. */
const GOLDEN_ANGLE = 137.508

/** Colour of the i-th human, as 0xRRGGBB. Distinct for every i in practice. */
export function humanColour(index: number): number {
  const hue = ((index * GOLDEN_ANGLE) % 360) / 360
  const saturation = 0.75
  const lightness = 0.6
  const a = saturation * Math.min(lightness, 1 - lightness)
  const channel = (n: number) => {
    const k = (n + hue * 12) % 12
    const value = lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
  }
  return (channel(0) << 16) | (channel(8) << 8) | channel(4)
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
  return spawnPoints.slice(0, config.humanCount).map((spawn, i) => {
    const archetype = ARCHETYPES[i % ARCHETYPES.length]!
    return {
      id: newId(),
      identity: {
        name: String(i + 1),
        archetype,
        appearance: { colour: humanColour(i) },
      },
      personality: rollTraits(rng, BASE_TRAITS[archetype]),
      needs: {
        hunger: nextInt(rng, 70, 100),
        thirst: nextInt(rng, 70, 100),
        energy: nextInt(rng, 70, 100),
        social: nextInt(rng, 70, 100),
      },
      position: { ...spawn },
      inventory: { food: 0, wood: 0 },
      memory: createMemory(config.mapSize * config.mapSize),
      activity: idle(0),
      status: { critical: [], speedMultiplier: 1 },
    }
  })
}
