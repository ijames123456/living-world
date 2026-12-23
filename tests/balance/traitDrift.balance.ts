import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { isNotableShift, TRAIT_DRIFT_CONFIG, type SimConfig, type TraitDriftConfig } from '../../src/simulation/engine/config'
import { createRng, nextFloat } from '../../src/shared/rng/rng'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { TICKS_PER_DAY } from '../../src/simulation/human/life'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Traits, WorldState } from '../../src/simulation/engine/types'

/**
 * Trait drift balance (D-091 step 4, V2_TRAIT_DRIFT.md "Balance gate"): New Game worlds with drift
 * off and on from the same seed. Skipped unless `BALANCE_DRIFT=1`:
 *   BALANCE_DRIFT=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-0 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/traitDrift.balance.ts
 * `BALANCE_ARM=off` or `on` runs one arm only (the off arm does not change between tuning rounds).
 * `BALANCE_GAIN`, `BALANCE_MAX_SHIFT` and `BALANCE_DAILY_RETURN` override the on arm's settings.
 * `BALANCE_SEEDS` defaults to 60-99, the seeds of the gate. `BALANCE_TICKS` defaults to 43 200.
 * `BALANCE_FROM` (file paths, one per line) skips the run, joins the arms of those parts by seed
 * (one preset, one tick count, one drift config) and writes the summary with the gate.
 * A run of both arms (or a join) over 40 seeds or more at full length fails if the gate is not met.
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string
  writeFileSync(path: string, text: string): void
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

type ArmId = 'off' | 'on'

export interface DriftArm {
  /** Hunger and thirst deaths, and those before day 2. */
  starved: number
  starvedEarly: number
  births: number
  aliveAtEnd: number
  /** Conversation sides that had a fact to tell, and those that told none (D-064). */
  couldTell: number
  heldBack: number
  /** Chance to hold back at those sides, summed: with current and with birth generosity. */
  holdChance: number
  holdChanceInnate: number
  /** Adults sampled each day from day 15, and those with a notable shift. */
  daySamples: number
  dayShifted: number
  /** Living adults at the end, those with a notable shift, and those beyond `FAR_SHIFT`. */
  adults: number
  shifted: number
  farShifted: number
  /** Standard deviation of a trait inside one archetype, averaged over traits and archetypes. */
  spread: number
  /** Adults counted in `spread`: archetypes with at least two. */
  spreadAdults: number
}

export interface DriftResult {
  seed: number
  off?: DriftArm
  on?: DriftArm
}

/** What one run writes to `BALANCE_OUT`. */
interface DriftPart {
  preset: PresetId
  /** Absent in the parts of the D-099 runs, which were all full length. */
  ticks?: number
  drift: TraitDriftConfig
  results: DriftResult[]
}

const FAR_SHIFT = 0.15
const FULL_TICKS = 43_200
const GATE_SEEDS = 40
const ARMS: readonly ArmId[] = ['off', 'on']

function envNumber(env: Record<string, string | undefined>, key: string, fallback: number): number {
  const value = env[key] ? Number(env[key]) : fallback
  if (!Number.isFinite(value)) throw new Error(`${key} is not a number: ${env[key]}`)
  return value
}

function oneOf<T extends string>(key: string, value: string, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) throw new Error(`${key} must be one of ${allowed.join(', ')}: ${value}`)
  return value as T
}

function driftConfig(env: Record<string, string | undefined>): TraitDriftConfig {
  const num = (key: string, fallback: number) => envNumber(env, key, fallback)
  return {
    maxShift: num('BALANCE_MAX_SHIFT', TRAIT_DRIFT_CONFIG.maxShift),
    dailyReturn: num('BALANCE_DAILY_RETURN', TRAIT_DRIFT_CONFIG.dailyReturn),
    gain: num('BALANCE_GAIN', TRAIT_DRIFT_CONFIG.gain),
  }
}

function simFor(seed: number, preset: PresetId, arm: ArmId): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  delete sim.traitDrift
  if (arm === 'on') sim.traitDrift = driftConfig(process.env)
  return sim
}

function emptyArm(): DriftArm {
  return { starved: 0, starvedEarly: 0, holdChance: 0, holdChanceInnate: 0, daySamples: 0, dayShifted: 0, births: 0, aliveAtEnd: 0, couldTell: 0, heldBack: 0, adults: 0, shifted: 0, farShifted: 0, spread: 0, spreadAdults: 0 }
}

/** Generosity now and at birth, read before a tick: drift runs last, so talks use these. */
type Traits0 = Map<string, { now: number; innate: number }>

function generosities(world: WorldState): Traits0 {
  return new Map(Object.values(world.humans).map((h) => [h.id, { now: h.personality.generosity, innate: (h.innate ?? h.personality).generosity }]))
}

/** The chance a speaker holds its fact back (D-064). */
const holdChance = (generosity: number) => Math.max(0, 1 - 2 * generosity)

function countTalk(arm: DriftArm, event: Extract<SimEvent, { type: 'human.conversed' }>, before: Traits0): void {
  for (const [side, told] of (event.data.told ?? []).entries()) {
    if (told.candidates === 0) continue
    arm.couldTell++
    if (told.kind === null) arm.heldBack++
    const speaker = before.get(event.actors[side]!)!
    arm.holdChance += holdChance(speaker.now)
    arm.holdChanceInnate += holdChance(speaker.innate)
  }
}

function countEvents(arm: DriftArm, events: readonly SimEvent[], before: Traits0): void {
  for (const event of events) {
    if (event.type === 'human.born') arm.births++
    else if (event.type === 'human.conversed') countTalk(arm, event, before)
    else if (event.type === 'human.died' && (event.data.cause === 'hunger' || event.data.cause === 'thirst')) {
      arm.starved++
      if (event.tick < 2 * TICKS_PER_DAY) arm.starvedEarly++
    }
  }
}

function adultsOf(world: WorldState): Human[] {
  const adultAge = world.config.population!.adultAgeTicks
  return Object.values(world.humans).filter((h) => world.tick - h.life!.bornTick >= adultAge)
}

function sampleDay(arm: DriftArm, world: WorldState): void {
  const adults = adultsOf(world)
  arm.daySamples += adults.length
  arm.dayShifted += adults.filter((h) => isNotableShift(largestShift(h))).length
}

function largestShift(human: Human): number {
  const { personality, innate } = human
  if (!innate) return 0
  return Math.max(...(Object.keys(innate) as (keyof Traits)[]).map((t) => Math.abs(personality[t] - innate[t])))
}

function deviation(values: number[]): number {
  const mean = values.reduce((a, v) => a + v, 0) / values.length
  return Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length)
}

/** Mean deviation over traits and archetypes, weighted by the adults of each archetype. */
function spreadOf(adults: Human[]): { spread: number; spreadAdults: number } {
  let total = 0
  let counted = 0
  for (const archetype of new Set(adults.map((h) => h.identity.archetype))) {
    const group = adults.filter((h) => h.identity.archetype === archetype)
    if (group.length < 2) continue
    const traits = Object.keys(group[0]!.personality) as (keyof Traits)[]
    const mean = traits.reduce((a, t) => a + deviation(group.map((h) => h.personality[t])), 0) / traits.length
    total += mean * group.length
    counted += group.length
  }
  return { spread: counted ? total / counted : 0, spreadAdults: counted }
}

function countEnd(arm: DriftArm, world: WorldState): void {
  const adults = adultsOf(world)
  arm.aliveAtEnd = Object.keys(world.humans).length
  arm.adults = adults.length
  arm.shifted = adults.filter((h) => isNotableShift(largestShift(h))).length
  arm.farShifted = adults.filter((h) => largestShift(h) > FAR_SHIFT + 1e-9).length
  Object.assign(arm, spreadOf(adults))
}

export function measureArm(seed: number, ticks: number, preset: PresetId, arm: ArmId): DriftArm {
  const world = createWorld({ seed, sim: simFor(seed, preset, arm) })
  const result = emptyArm()
  for (let i = 0; i < ticks; i++) {
    const before = generosities(world)
    countEvents(result, tick(world).events, before)
    if (world.tick % TICKS_PER_DAY === 0 && world.tick >= ticks / 2) sampleDay(result, world)
  }
  countEnd(result, world)
  return result
}

/** Totals over seeds, one arm. */
function total(results: DriftResult[], arm: ArmId) {
  const arms = results.map((r) => r[arm]!)
  const sum = (pick: (a: DriftArm) => number) => arms.reduce((n, a) => n + pick(a), 0)
  const adults = sum((a) => a.adults)
  return {
    starved: sum((a) => a.starved),
    starvedEarly: sum((a) => a.starvedEarly),
    births: sum((a) => a.births),
    aliveAtEnd: sum((a) => a.aliveAtEnd),
    heldBackRate: sum((a) => a.heldBack) / Math.max(1, sum((a) => a.couldTell)),
    heldWithin: sum((a) => a.holdChance) / Math.max(1e-9, sum((a) => a.holdChanceInnate)),
    adults,
    shiftedAtEnd: sum((a) => a.shifted) / Math.max(1, adults),
    shiftedShare: sum((a) => a.dayShifted) / Math.max(1, sum((a) => a.daySamples)),
    farShare: sum((a) => a.farShifted) / Math.max(1, adults),
    spread: sum((a) => a.spread * a.spreadAdults) / Math.max(1, sum((a) => a.spreadAdults)),
  }
}

/** One-sided paired permutation test: how often random sign flips reach the observed total. */
function permutationP(differences: number[]): number {
  const observed = differences.reduce((n, d) => n + d, 0)
  const rng = createRng(99)
  const rounds = 20_000
  let reached = 0
  for (let k = 0; k < rounds; k++) {
    const flipped = differences.reduce((n, d) => n + (nextFloat(rng) < 0.5 ? -d : d), 0)
    if (flipped >= observed) reached++
  }
  return reached / rounds
}

/** A births or survival ratio against the gate: 80 seeds settle the band around 0.9. */
function survival(ratio: number, seeds: number): 'pass' | 'fail' | 'extend' {
  if (seeds < 80 && ratio >= 0.85 && ratio < 0.95) return 'extend'
  return ratio >= 0.9 ? 'pass' : 'fail'
}

/** The balance gate of the design (D-099), off against on. */
export function summarizeDrift(results: DriftResult[]) {
  const off = total(results, 'off')
  const on = total(results, 'on')
  const starvedP = permutationP(results.map((r) => r.on!.starved - r.off!.starved))
  const births = on.births / off.births
  const alive = on.aliveAtEnd / off.aliveAtEnd
  const gate = {
    starved: on.starved <= off.starved || starvedP >= 0.05,
    births: survival(births, results.length),
    aliveAtEnd: survival(alive, results.length),
    heldBack: on.heldWithin <= 1.5,
    shiftedShare: on.shiftedShare >= 0.25 && on.shiftedShare <= 0.6,
    farShare: on.farShare < 0.1,
    spread: on.spread > off.spread,
  }
  return { seeds: results.length, off, on, starvedP, births, alive, gate }
}

function seedRange(text: string | undefined): number[] {
  const [first, last] = (text || '60-99').split('-').map(Number)
  if (!Number.isInteger(first) || !Number.isInteger(last) || first! > last!) throw new Error(`BALANCE_SEEDS must be first-last: ${text}`)
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

/** One run made of several parts. Parts that do not belong together are an error. */
function join(parts: DriftPart[]): DriftPart {
  const same = (what: string, values: string[]) => {
    if (new Set(values).size > 1) throw new Error(`parts differ in ${what}: ${[...new Set(values)].join(' / ')}`)
  }
  same('preset', parts.map((p) => p.preset))
  same('ticks', parts.map((p) => String(p.ticks ?? FULL_TICKS)))
  // Only the on arm reads the drift config, so off-only parts may carry any.
  const onParts = parts.filter((p) => p.results.some((r) => r.on))
  same('drift', onParts.map((p) => JSON.stringify(p.drift)))
  const bySeed = new Map<number, DriftResult>()
  for (const result of parts.flatMap((p) => p.results)) {
    const known = bySeed.get(result.seed)
    if (ARMS.some((arm) => known?.[arm] && result[arm])) throw new Error(`seed ${result.seed} has the same arm twice`)
    bySeed.set(result.seed, { ...known, ...result })
  }
  const results = [...bySeed.values()].sort((a, b) => a.seed - b.seed)
  return { preset: parts[0]!.preset, ticks: parts[0]!.ticks ?? FULL_TICKS, drift: (onParts[0] ?? parts[0]!).drift, results }
}

/** The gate measures that did not pass, `extend` included. */
function unmet(gate: ReturnType<typeof summarizeDrift>['gate']): string[] {
  return Object.entries(gate).flatMap(([name, value]) => (value === true || value === 'pass' ? [] : [`${name}: ${value}`]))
}

function measureSeed(seed: number, ticks: number, preset: PresetId, arms: readonly ArmId[]): DriftResult {
  const result: DriftResult = { seed }
  for (const arm of arms) result[arm] = measureArm(seed, ticks, preset, arm)
  return result
}

function measureRun(env: Record<string, string | undefined>, arms: readonly ArmId[]): DriftPart {
  const preset = oneOf('BALANCE_PRESET', env.BALANCE_PRESET ?? 'normal', Object.keys(PRESETS) as PresetId[])
  const ticks = envNumber(env, 'BALANCE_TICKS', FULL_TICKS)
  const drift = driftConfig(env)
  const results = seedRange(env.BALANCE_SEEDS).map((seed) => measureSeed(seed, ticks, preset, arms))
  return { preset, ticks, drift, results }
}

describe.runIf(process.env.BALANCE_DRIFT === '1')('trait drift balance (D-091 step 4)', () => {
  it('counts the same for the same seed', { timeout: 600_000 }, () => {
    expect(measureArm(1, 2000, 'normal', 'on')).toEqual(measureArm(1, 2000, 'normal', 'on'))
  })

  it('refuses to join parts that do not belong together', () => {
    const part = (preset: PresetId, arm: ArmId): DriftPart => ({ preset, drift: driftConfig({}), results: [{ seed: 1, [arm]: emptyArm() }] })
    expect(join([part('normal', 'off'), part('normal', 'on')]).results).toHaveLength(1)
    expect(() => join([part('normal', 'off'), part('hard', 'on')])).toThrow('preset')
    expect(() => join([part('normal', 'on'), part('normal', 'on')])).toThrow('twice')
  })

  it('measures drift on against off', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const env = process.env
    const single = env.BALANCE_ARM && !env.BALANCE_FROM ? oneOf('BALANCE_ARM', env.BALANCE_ARM, ARMS) : null
    const run = env.BALANCE_FROM
      ? join(env.BALANCE_FROM.split('\n').map((file) => JSON.parse(fs.readFileSync(file, 'utf8')) as DriftPart))
      : measureRun(env, single ? [single] : ARMS)
    const complete = run.results.every((r) => r.off && r.on)
    const summary = complete ? summarizeDrift(run.results) : null
    if (env.BALANCE_OUT) fs.writeFileSync(env.BALANCE_OUT, JSON.stringify({ ...run, summary }, null, 2))
    expect(run.results.length).toBeGreaterThan(0)
    if (single) return
    expect(summary, 'a seed lacks an arm').not.toBeNull()
    if (run.ticks === FULL_TICKS && run.results.length >= GATE_SEEDS) expect(unmet(summary!.gate)).toEqual([])
  })
})
