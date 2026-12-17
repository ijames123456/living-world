import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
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
  /** `human.discovered` events (M6 denominator). */
  discovered: number
  /** `human.confirmed_knowledge` events (M6 numerator, M7). */
  confirmed: number
  /** `human.shared_knowledge` events. */
  shared: number
  /** `human.shared_food` events (D-069). */
  foodShared: number
  /** `human.hunted` events (D-071). */
  hunted: number
  /** Shelters standing at the end, the starting one included (T-030c). */
  shelters: number
  /** Tree tiles felled into grass by the end (D-073). */
  treesFelled: number
}

/**
 * `knowledge` false runs the V1 behaviour (A/B runs). `startingShelter` false measures a New
 * Game world: no shelter at the start and humans spawned anywhere (T-030c, D-063).
 */
export function measureSeed(seed: number, ticks: number, knowledge = true, startingShelter = true, base = DEFAULT_CONFIG): SeedMetrics {
  const sim = structuredClone(base)
  sim.social.knowledge.enabled = knowledge
  if (!startingShelter) sim.startingShelter = false
  const world = createWorld({ seed, sim })
  const humans = listHumans(world)
  const startTiles = world.map.tiles.slice()
  const criticalTicks = new Map<string, number>()
  const seekTicks = new Map<string, number>()
  const socialZeroTicks = new Map<string, number>()
  let reachedZero = false
  let conversations = 0
  let invitations = 0
  let declines = 0
  let discovered = 0
  let confirmed = 0
  let shared = 0
  let foodShared = 0
  let hunted = 0

  for (let i = 0; i < ticks; i++) {
    const { events } = tick(world)
    for (const event of events) {
      if (event.type === 'human.conversed') conversations++
      else if (event.type === 'human.invited') invitations++
      else if (event.type === 'human.declined') declines++
      else if (event.type === 'human.discovered') discovered++
      else if (event.type === 'human.confirmed_knowledge') confirmed++
      else if (event.type === 'human.shared_knowledge') shared++
      else if (event.type === 'human.shared_food') foodShared++
      else if (event.type === 'human.hunted') hunted++
    }
    for (const human of humans) {
      // A human who died stops counting: its needs would stay at zero for ever.
      if (!(human.id in world.humans)) continue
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
    discovered,
    confirmed,
    shared,
    foodShared,
    hunted,
    shelters: Object.keys(world.structures).length,
    treesFelled: startTiles.filter((tile, i) => tile === 'tree' && world.map.tiles[i] !== 'tree').length,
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
  conversationsTotal: number
  discovered: number
  confirmed: number
  shared: number
  foodShared: number
  hunted: number
  /** Shelters standing at the end, summed over seeds. */
  shelters: number
  /** Tree tiles felled, summed over seeds (D-073). */
  treesFelled: number
  /** M6: confirmed / shared (told facts that later proved true). */
  confirmShare: number
  /** M7: seeds with at least one confirmed fact. */
  seedsWithConfirmed: number
}

export function summarize(results: SeedMetrics[]): BalanceSummary {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const mean = (xs: number[]) => sum(xs) / xs.length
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
    conversationsTotal: sum(results.map((r) => r.conversations)),
    discovered: sum(results.map((r) => r.discovered)),
    confirmed: sum(results.map((r) => r.confirmed)),
    shared: sum(results.map((r) => r.shared)),
    foodShared: sum(results.map((r) => r.foodShared)),
    hunted: sum(results.map((r) => r.hunted)),
    shelters: sum(results.map((r) => r.shelters)),
    treesFelled: sum(results.map((r) => r.treesFelled)),
    confirmShare: sum(results.map((r) => r.confirmed)) / Math.max(1, sum(results.map((r) => r.shared))),
    seedsWithConfirmed: results.filter((r) => r.confirmed > 0).length,
    socialZeroShare: mean(results.map((r) => r.socialZeroShare)),
    exploredShare: mean(results.map((r) => r.exploredShare)),
    exploreSeekShare: Object.fromEntries(
      [...archetypes].map((a) => [a, mean(results.map((r) => r.exploreSeekShare[a] ?? 0))]),
    ),
  }
}
