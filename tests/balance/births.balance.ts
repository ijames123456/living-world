import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { manhattan } from '../../src/shared/utils/grid'
import type { PopulationConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'

/**
 * T-043 C4a diagnosis: why New Game worlds have fewer births with
 * `ai.buildWithoutReachableShelter` on. Reads the birth rules of `human/birth.ts` from outside
 * (B1 to B7) without changing them. Skipped unless `BALANCE_BIRTHS=1`, so `npm run balance` is unchanged:
 *   BALANCE_BIRTHS=1 BALANCE_PRESET=normal BALANCE_REST_FLAG=on BALANCE_SEEDS=0-1 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/births.balance.ts
 * A "fond pair" is an adult woman and an adult man, not kin, each with affinity >= `birthAffinity`
 * for the other. Clause counts are per human tick, each clause on its own.
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  writeFileSync(path: string, text: string): void
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

type Clause = 'child' | 'cooldown' | 'inShelter' | 'critical'
const CLAUSES: Clause[] = ['child', 'cooldown', 'inShelter', 'critical']

export interface BirthMetrics {
  seed: number
  births: number
  humanTicks: number
  /** Human ticks on which each `isReady` clause fails, each counted on its own. */
  clauseFails: Record<Clause, number>
  /** Human ticks failing only because the human rests in a shelter. */
  blockedOnlyByShelter: number
  /** Fond pair ticks, and their summed Manhattan distance (joined edges count). */
  fondPairTicks: number
  fondDistanceSum: number
  /** Fond pair ticks within `birthDistance`. */
  fondNearTicks: number
  /** Of those near: both partners ready (a birth, unless the cap or another pair came first). */
  fondNearReady: number
  /** Of those near: ticks on which each clause fails for at least one partner. */
  fondNearClause: Record<Clause, number>
  /** Pairs that were fond at some tick, and of those the pairs that never rested in the same shelter at once. */
  fondPairsEver: number
  fondNeverCoRested: number
  /** Ticks at `maxPopulation`. */
  capTicks: number
}

function seedRange(text: string | undefined): number[] {
  if (text?.includes(',')) return text.split(',').map(Number)
  const [first, last] = text ? text.split('-').map(Number) : [0, 19]
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

function parents(human: Human): string[] {
  const { motherId, fatherId } = human.life!
  return [motherId, fatherId].filter((id): id is string => id !== null)
}

/** B7 as `birth.ts` reads it: parent, grandparent, sibling or half-sibling. */
function areKin(world: WorldState, a: Human, b: Human): boolean {
  const ancestors = (human: Human) => {
    const set = new Set(parents(human))
    for (const id of [...set]) {
      const record = world.population!.records[id]
      for (const grand of [record?.motherId, record?.fatherId]) if (grand) set.add(grand)
    }
    return set
  }
  if (ancestors(a).has(b.id) || ancestors(b).has(a.id)) return true
  const ofB = new Set(parents(b))
  return parents(a).some((id) => ofB.has(id))
}

function failing(world: WorldState, config: PopulationConfig, human: Human): Set<Clause> {
  const { life, status, activity } = human
  const fails = new Set<Clause>()
  if (world.tick - life!.bornTick < config.adultAgeTicks) fails.add('child')
  if (life!.lastBirthTick !== null && world.tick - life!.lastBirthTick < config.birthCooldownTicks) fails.add('cooldown')
  if (activity.kind === 'rest' && activity.targetId !== null) fails.add('inShelter')
  if (status.critical.includes('hunger') || status.critical.includes('thirst')) fails.add('critical')
  return fails
}

const zeroClauses = (): Record<Clause, number> => ({ child: 0, cooldown: 0, inShelter: 0, critical: 0 })

interface PairState {
  everFond: Set<string>
  coRested: Set<string>
}

function countPair(world: WorldState, m: BirthMetrics, pair: [Human, Human], fails: Map<string, Set<Clause>>, state: PairState): void {
  const config = world.config.population!
  const [woman, man] = pair
  const key = `${woman.id}|${man.id}`
  const restIn = (h: Human) => (h.activity.kind === 'rest' ? h.activity.targetId : null)
  const shelter = restIn(woman)
  if (shelter !== null && shelter === restIn(man)) state.coRested.add(key)
  const fondOf = (a: Human, b: Human) => (a.memory.humans[b.id]?.affinity ?? 0) >= config.birthAffinity
  const fw = fails.get(woman.id)!
  const fm = fails.get(man.id)!
  if (fw.has('child') || fm.has('child') || !fondOf(woman, man) || !fondOf(man, woman) || areKin(world, woman, man)) return
  state.everFond.add(key)
  const distance = manhattan(world.map, woman.position, man.position)
  m.fondPairTicks++
  m.fondDistanceSum += distance
  if (distance > config.birthDistance) return
  m.fondNearTicks++
  if (fw.size === 0 && fm.size === 0) m.fondNearReady++
  for (const clause of CLAUSES) if (fw.has(clause) || fm.has(clause)) m.fondNearClause[clause]++
}

function countTick(world: WorldState, m: BirthMetrics, state: PairState): void {
  const config = world.config.population!
  const humans = listHumans(world)
  if (humans.length >= config.maxPopulation) m.capTicks++
  const fails = new Map<string, Set<Clause>>()
  for (const human of humans) {
    const f = failing(world, config, human)
    fails.set(human.id, f)
    m.humanTicks++
    for (const clause of f) m.clauseFails[clause]++
    if (f.size === 1 && f.has('inShelter')) m.blockedOnlyByShelter++
  }
  const men = humans.filter((h) => h.life?.sex === 'male')
  for (const woman of humans) {
    if (woman.life?.sex !== 'female') continue
    for (const man of men) countPair(world, m, [woman, man], fails, state)
  }
}

function measure(seed: number, ticks: number, preset: PresetId, flag: boolean): BirthMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  // The C4a measurement, without wolves (T-043 C4); `BALANCE_KEEP_WOLVES=1` keeps them (D2, M3 diagnosis).
  if (process.env.BALANCE_KEEP_WOLVES !== '1') delete sim.wolves
  if (flag) sim.ai.buildWithoutReachableShelter = true
  else delete sim.ai.buildWithoutReachableShelter
  const world = createWorld({ seed, sim })
  const m: BirthMetrics = {
    seed, births: 0, humanTicks: 0, clauseFails: zeroClauses(), blockedOnlyByShelter: 0,
    fondPairTicks: 0, fondDistanceSum: 0, fondNearTicks: 0, fondNearReady: 0, fondNearClause: zeroClauses(),
    fondPairsEver: 0, fondNeverCoRested: 0, capTicks: 0,
  }
  const state: PairState = { everFond: new Set(), coRested: new Set() }
  for (let i = 0; i < ticks; i++) {
    const { events } = tick(world)
    m.births += events.filter((event) => event.type === 'human.born').length
    countTick(world, m, state)
  }
  m.fondPairsEver = state.everFond.size
  m.fondNeverCoRested = [...state.everFond].filter((key) => !state.coRested.has(key)).length
  return m
}

describe.runIf(process.env.BALANCE_BIRTHS === '1')('births with and without the build flag (T-043 C4a)', () => {
  it('measures birth preconditions', { timeout: 24 * 3_600_000 }, async () => {
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const flag = process.env.BALANCE_REST_FLAG !== 'off'
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results = seedRange(process.env.BALANCE_SEEDS).map((seed) => measure(seed, ticks, preset, flag))
    const out = process.env.BALANCE_OUT
    if (out) (await loadFs()).writeFileSync(out, JSON.stringify({ preset, flag, results }, null, 2))
    expect(results.length).toBeGreaterThan(0)
  })
})
