import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { listHumans } from '../../src/simulation/selectors'

/** Balance metrics for one seed (V2 design, section 11.1). */
export interface SeedMetrics {
  seed: number
  ticks: number
  /** Worst share of ticks one human spent with hunger or thirst critical (M1). */
  worstCriticalShare: number
  /** True when any human reached 0 hunger or 0 thirst (M2). */
  reachedZero: boolean
  /** `human.conversed` events (M3). */
  conversations: number
  invitations: number
  declines: number
  /** Mean share of ticks a human spent with the social need at 0. */
  socialZeroShare: number
  /** Mean share of map tiles a human has seen at the end (M4). */
  exploredShare: number
  /** Share of ticks spent exploring towards unknown tiles, per archetype (M5). */
  exploreSeekShare: Record<string, number>
}

export function measureSeed(seed: number, ticks: number): SeedMetrics {
  const world = createWorld({ seed })
  const humans = listHumans(world)
  const criticalTicks = new Map<string, number>()
  const seekTicks = new Map<string, number>()
  const socialZeroTicks = new Map<string, number>()
  let reachedZero = false
  let conversations = 0
  let invitations = 0
  let declines = 0

  for (let i = 0; i < ticks; i++) {
    const { events } = tick(world)
    for (const event of events) {
      if (event.type === 'human.conversed') conversations++
      else if (event.type === 'human.invited') invitations++
      else if (event.type === 'human.declined') declines++
    }
    for (const human of humans) {
      const { hunger, thirst } = human.needs
      if (hunger <= 0 || thirst <= 0) reachedZero = true
      if (human.status.critical.includes('hunger') || human.status.critical.includes('thirst')) {
        criticalTicks.set(human.id, (criticalTicks.get(human.id) ?? 0) + 1)
      }
      if (human.needs.social <= 0) {
        socialZeroTicks.set(human.id, (socialZeroTicks.get(human.id) ?? 0) + 1)
      }
      if (human.activity.kind === 'explore' && human.activity.seeking) {
        seekTicks.set(human.id, (seekTicks.get(human.id) ?? 0) + 1)
      }
    }
  }

  const tileCount = world.map.tiles.length
  const explored = humans.map((h) => h.memory.tiles.filter((t) => t !== null).length / tileCount)
  const byArchetype: Record<string, number[]> = {}
  for (const human of humans) {
    const share = (seekTicks.get(human.id) ?? 0) / ticks
    ;(byArchetype[human.identity.archetype] ??= []).push(share)
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

  return {
    seed,
    ticks,
    worstCriticalShare: Math.max(...humans.map((h) => (criticalTicks.get(h.id) ?? 0) / ticks)),
    reachedZero,
    conversations,
    invitations,
    declines,
    socialZeroShare: mean(humans.map((h) => (socialZeroTicks.get(h.id) ?? 0) / ticks)),
    exploredShare: mean(explored),
    exploreSeekShare: Object.fromEntries(
      Object.entries(byArchetype).map(([key, xs]) => [key, mean(xs)]),
    ),
  }
}

export interface BalanceSummary {
  seeds: number
  worstCriticalShare: number
  seedsReachedZero: number
  conversations: { min: number; max: number }
  declines: { min: number; max: number }
  socialZeroShare: number
  exploredShare: number
  exploreSeekShare: Record<string, number>
}

export function summarize(results: SeedMetrics[]): BalanceSummary {
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const archetypes = new Set(results.flatMap((r) => Object.keys(r.exploreSeekShare)))
  return {
    seeds: results.length,
    worstCriticalShare: Math.max(...results.map((r) => r.worstCriticalShare)),
    seedsReachedZero: results.filter((r) => r.reachedZero).length,
    conversations: {
      min: Math.min(...results.map((r) => r.conversations)),
      max: Math.max(...results.map((r) => r.conversations)),
    },
    declines: {
      min: Math.min(...results.map((r) => r.declines)),
      max: Math.max(...results.map((r) => r.declines)),
    },
    socialZeroShare: mean(results.map((r) => r.socialZeroShare)),
    exploredShare: mean(results.map((r) => r.exploredShare)),
    exploreSeekShare: Object.fromEntries(
      [...archetypes].map((a) => [a, mean(results.map((r) => r.exploreSeekShare[a] ?? 0))]),
    ),
  }
}
