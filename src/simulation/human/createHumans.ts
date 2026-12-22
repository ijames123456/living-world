import { createRng, deriveSeed, nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import type { TilePos } from '../../shared/utils/grid'
import { letterName } from '../../shared/utils/letterName'
import type { SimConfig } from '../engine/config'
import type { Archetype, Human, Traits } from '../engine/types'
import { createMemory } from '../memory/memory'
import { idle } from './activity'

const ARCHETYPES: Archetype[] = ['explorer', 'settler', 'social', 'hunter', 'caretaker', 'loner']

type CoreTraits = Pick<Traits, 'curiosity' | 'sociability' | 'diligence' | 'caution'>
type ExtraTraits = Pick<Traits, 'courage' | 'generosity' | 'patience'>

const BASE_TRAITS: Record<Archetype, CoreTraits> = {
  explorer: { curiosity: 0.8, sociability: 0.4, diligence: 0.5, caution: 0.3 },
  settler: { curiosity: 0.3, sociability: 0.5, diligence: 0.8, caution: 0.7 },
  social: { curiosity: 0.5, sociability: 0.85, diligence: 0.4, caution: 0.5 },
  hunter: { curiosity: 0.5, sociability: 0.25, diligence: 0.8, caution: 0.4 },
  caretaker: { curiosity: 0.4, sociability: 0.75, diligence: 0.6, caution: 0.75 },
  loner: { curiosity: 0.8, sociability: 0.15, diligence: 0.5, caution: 0.4 },
}

/** Traits added by D-064. The first three archetypes stay neutral, so old seeds behave as before. */
const EXTRA_TRAITS: Partial<Record<Archetype, ExtraTraits>> = {
  hunter: { courage: 0.85, generosity: 0.4, patience: 0.6 },
  caretaker: { courage: 0.35, generosity: 0.85, patience: 0.65 },
  loner: { courage: 0.65, generosity: 0.3, patience: 0.6 },
}

const NEUTRAL_EXTRA: ExtraTraits = { courage: 0.5, generosity: 0.5, patience: 0.5 }

/** The unrolled traits of an archetype. It draws nothing (Creator `add_human`, D-081 Q12). */
export function baseTraits(archetype: Archetype): Traits {
  return { ...BASE_TRAITS[archetype], ...(EXTRA_TRAITS[archetype] ?? NEUTRAL_EXTRA) }
}

/** Traits in a fixed order, for scans and for the order a child's noise is drawn (D-081). */
export const TRAIT_KEYS = ['curiosity', 'sociability', 'diligence', 'caution', 'courage', 'generosity', 'patience'] as const

/**
 * The archetype whose base traits are nearest to `traits` (squared distance over all seven; a tie
 * goes to the earlier archetype). It draws nothing. A child's label only (D-081, Q15).
 */
export function nearestArchetype(traits: Traits): Archetype {
  let best = ARCHETYPES[0]!
  let bestDistance = Infinity
  for (const archetype of ARCHETYPES) {
    const base: Traits = { ...BASE_TRAITS[archetype], ...(EXTRA_TRAITS[archetype] ?? NEUTRAL_EXTRA) }
    let distance = 0
    for (const key of TRAIT_KEYS) distance += (traits[key] - base[key]) ** 2
    if (distance < bestDistance) {
      best = archetype
      bestDistance = distance
    }
  }
  return best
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

function roll(rng: RngState, value: number): number {
  return Math.min(1, Math.max(0, value + (nextFloat(rng) * 2 - 1) * TRAIT_VARIATION))
}

function rollTraits(rng: RngState, base: CoreTraits): CoreTraits {
  return {
    curiosity: roll(rng, base.curiosity),
    sociability: roll(rng, base.sociability),
    diligence: roll(rng, base.diligence),
    caution: roll(rng, base.caution),
  }
}

/** Uses its own stream, so the draws of the older traits and needs do not move. */
function rollExtraTraits(rng: RngState, base: ExtraTraits | undefined): ExtraTraits {
  if (!base) return { courage: 0.5, generosity: 0.5, patience: 0.5 }
  return {
    courage: roll(rng, base.courage),
    generosity: roll(rng, base.generosity),
    patience: roll(rng, base.patience),
  }
}

/**
 * The `innate` field of a new human: a copy of its birth traits when drift is on, else no key.
 *
 * @param config - The world settings.
 * @param traits - The traits the human starts with.
 * @returns An object to spread into the new human.
 */
export function innateOf(config: SimConfig, traits: Traits): { innate?: Traits } {
  return config.traitDrift ? { innate: { ...traits } } : {}
}

/**
 * Rolls the traits of one founder.
 *
 * @param rng - The stream of the older traits and needs.
 * @param extraRng - The stream of the traits added by D-064.
 * @param archetype - The founder's archetype.
 * @returns The seven traits.
 */
function foundingTraits(rng: RngState, extraRng: RngState, archetype: Archetype): Traits {
  return { ...rollTraits(rng, BASE_TRAITS[archetype]), ...rollExtraTraits(extraRng, EXTRA_TRAITS[archetype]) }
}

/**
 * Makes the founders, one on each spawn point up to `config.humanCount`.
 *
 * @param seed - The world seed.
 * @param config - The world settings.
 * @param spawnPoints - Where the founders may stand.
 * @param newId - Gives the next human id.
 * @returns The new humans.
 */
export function createHumans(
  seed: number,
  config: SimConfig,
  spawnPoints: TilePos[],
  newId: () => string,
): Human[] {
  const rng = createRng(deriveSeed(seed, 'humans'))
  const extraRng = createRng(deriveSeed(seed, 'humans-extra-traits'))
  return spawnPoints.slice(0, config.humanCount).map((spawn, i) => {
    const archetype = ARCHETYPES[i % ARCHETYPES.length]!
    const personality = foundingTraits(rng, extraRng, archetype)
    return {
      id: newId(),
      identity: {
        name: letterName(i + 1),
        archetype,
        appearance: { colour: humanColour(i) },
      },
      personality,
      ...innateOf(config, personality),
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
