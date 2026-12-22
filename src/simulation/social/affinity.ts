import { nextFloat, type RngState } from '../../shared/rng/rng'
import type { SimConfig } from '../engine/config'
import type { Traits } from '../engine/types'

const TRAITS: (keyof Traits)[] = ['curiosity', 'sociability', 'diligence', 'caution']

/**
 * 1 for identical traits, 0 for opposite ones.
 * @param a Traits of one human.
 * @param b Traits of the other.
 * @returns From 0 to 1, comparing curiosity, sociability, diligence and caution only.
 */
export function compatibility(a: Traits, b: Traits): number {
  const gap = TRAITS.reduce((sum, trait) => sum + Math.abs(a[trait] - b[trait]), 0)
  return 1 - gap / TRAITS.length
}

/**
 * Affinity change for one side of a conversation. Compatible pairs grow closer and
 * incompatible ones apart. Both that change and the seeded noise scale with how much
 * of the conversation took place, so a short interrupted one changes little either way.
 * @param compat Compatibility of the pair, 0 to 1.
 * @param ticks Ticks the conversation ran.
 * @param length Planned length in ticks, above 0.
 * @param social Social settings, for the size of the change and of the noise.
 * @param rng Stream, advanced in place by one draw.
 * @returns The change for one side. The noise can outweigh a weak compatibility and flip its sign.
 */
export function affinityDelta(
  compat: number,
  ticks: number,
  length: number,
  { affinityPerConversation, affinityNoise }: SimConfig['social'],
  rng: RngState,
): number {
  const fraction = Math.min(1, ticks / length)
  const noise = (nextFloat(rng) * 2 - 1) * affinityNoise
  return (affinityPerConversation * (2 * compat - 1) + noise) * fraction
}

/**
 * Keeps an affinity within -100 to 100.
 * @param value The affinity.
 * @returns The clamped affinity.
 */
export const clampAffinity = (value: number) => Math.min(100, Math.max(-100, value))
