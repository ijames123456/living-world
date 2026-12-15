import { nextFloat, type RngState } from '../../shared/rng/rng'
import type { SimConfig } from '../engine/config'
import type { Traits } from '../engine/types'

const TRAITS: (keyof Traits)[] = ['curiosity', 'sociability', 'diligence', 'caution']

/** 1 for identical traits, 0 for opposite ones. */
export function compatibility(a: Traits, b: Traits): number {
  const gap = TRAITS.reduce((sum, trait) => sum + Math.abs(a[trait] - b[trait]), 0)
  return 1 - gap / TRAITS.length
}

/**
 * Affinity change for one side of a conversation. Compatible pairs grow closer and
 * incompatible ones apart. Both that change and the seeded noise scale with how much
 * of the conversation took place, so a short interrupted one changes little either way.
 */
export function affinityDelta(
  compat: number,
  ticks: number,
  { conversationTicks, affinityPerConversation, affinityNoise }: SimConfig['social'],
  rng: RngState,
): number {
  const fraction = Math.min(1, ticks / conversationTicks)
  const noise = (nextFloat(rng) * 2 - 1) * affinityNoise
  return (affinityPerConversation * (2 * compat - 1) + noise) * fraction
}

export const clampAffinity = (value: number) => Math.min(100, Math.max(-100, value))
