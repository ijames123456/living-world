import { createRng, nextFloat } from '../../src/shared/rng/rng'
import type { DaySample, Pooled, RunResult } from './communities'

/**
 * The acceptance rows C2 to C8 and C10 of V3_COMMUNITIES.md section 12, as pure functions over
 * finished runs. The thresholds are fixed there; do not change them after a gate run.
 */

export type Verdict = 'pass' | 'fail' | 'extend' | 'no data' | 'reported'

export interface Row {
  id: string
  metric: string
  value: string
  threshold: string
  verdict: Verdict
  counts: string
}

/** The runs of one preset, one founder count and one length; the same seeds in the same order. */
export interface Arms {
  off: RunResult[]
  on: RunResult[]
  settle?: RunResult[]
}

const GATE_DAY = 30
const MIN_LIVING = 12
const PERMUTATION_SEED = 99
const PERMUTATION_ROUNDS = 20_000
const FINAL_SEEDS = 80

const sum = <T>(items: readonly T[], pick: (item: T) => number) => items.reduce((n, item) => n + pick(item), 0)
const judge = (ok: boolean): Verdict => (ok ? 'pass' : 'fail')
const percent = (value: number) => `${(value * 100).toFixed(1)}%`

/** Middle value, or the mean of the two middle ones. */
export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error('median of no values')
  const sorted = values.toSorted((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2
}

export function dayOf(run: RunResult, day: number): DaySample {
  const sample = run.days.find((d) => d.day === day)
  if (!sample) throw new Error(`seed ${run.spec.seed} has no sample of day ${day}`)
  return sample
}

export const starved = (run: RunResult) => run.deaths.hunger + run.deaths.thirst

/** One-sided paired permutation test (D-099): how often random sign flips reach the observed total. */
export function permutationP(differences: readonly number[]): number {
  const observed = sum(differences, (d) => d)
  const rng = createRng(PERMUTATION_SEED)
  let reached = 0
  for (let k = 0; k < PERMUTATION_ROUNDS; k++) {
    const flipped = differences.reduce((n, d) => n + (nextFloat(rng) < 0.5 ? -d : d), 0)
    if (flipped >= observed) reached++
  }
  return reached / PERMUTATION_ROUNDS
}

/** On against off (D-099): 80 seeds settle the band around 0.9. */
export function survival(on: number, off: number, seeds: number): Verdict {
  if (off === 0) return 'no data'
  const ratio = on / off
  if (seeds < FINAL_SEEDS && ratio >= 0.85 && ratio < 0.95) return 'extend'
  return judge(ratio >= 0.9)
}

export function rowC2(on: readonly RunResult[]): Row {
  const passed = on.filter((run) => (dayOf(run, GATE_DAY).groupSizes[0] ?? 0) >= 3).length
  const share = passed / on.length
  return { id: 'C2', metric: 'Seeds with a group of 3+ at day 30', value: percent(share), threshold: '>= 75%', verdict: judge(share >= 0.75), counts: `${passed}/${on.length} seeds` }
}

export function rowC3(on: readonly RunResult[]): Row {
  const base = { id: 'C3', metric: 'Largest group / living at day 30, median', threshold: '<= 60%' }
  const days = on.map((run) => dayOf(run, GATE_DAY)).filter((d) => d.living >= MIN_LIVING)
  const counts = `${days.length}/${on.length} seeds with ${MIN_LIVING}+ living`
  if (days.length === 0) return { ...base, value: '-', verdict: 'no data', counts }
  const shares = days.map((d) => (d.groupSizes[0] ?? 0) / d.living)
  const value = median(shares)
  return { ...base, value: percent(value), verdict: judge(value <= 0.6), counts: `${counts}; max ${percent(Math.max(...shares))}` }
}

export function rowC4(on: readonly RunResult[]): Row {
  const base = { id: 'C4', metric: 'Believed memberships that are true', threshold: '>= 60%' }
  const days = on.flatMap((run) => run.days)
  const believed = sum(days, (d) => d.believed)
  const right = sum(days, (d) => d.trueBeliefs)
  const first = `${sum(days, (d) => d.trueFirst)}/${sum(days, (d) => d.believedFirst)}`
  const dead = sum(days, (d) => d.believedDead)
  const counts = `${right}/${believed}; first-hand ${first}; naming a dead human ${dead}`
  if (believed === 0) return { ...base, value: '-', verdict: 'no data', counts }
  return { ...base, value: percent(right / believed), verdict: judge(right / believed >= 0.6), counts }
}

const pool = (parts: readonly Pooled[]): Pooled => ({ sum: sum(parts, (p) => p.sum), count: sum(parts, (p) => p.count) })
const meanOf = (p: Pooled) => p.sum / p.count

/** `settle` over `on`, as text for the count column. */
function ratioText(settle: Pooled, on: Pooled): string {
  return `${(meanOf(settle) / meanOf(on)).toFixed(3)}x (${meanOf(settle).toFixed(1)} / ${meanOf(on).toFixed(1)})`
}

export function rowC5(settle: readonly RunResult[], on: readonly RunResult[]): Row {
  const daily = (runs: readonly RunResult[], pick: (d: DaySample) => Pooled) => pool(runs.flatMap((run) => run.days.map(pick)))
  const base = { id: 'C5', metric: 'Mean member distance, settle on / off', threshold: '<= 0.9x' }
  const [a, b] = [daily(settle, (d) => d.pairs), daily(on, (d) => d.pairs)]
  const counts = `${a.count} / ${b.count} pairs`
  if (a.count === 0 || b.count === 0) return { ...base, value: '-', verdict: 'no data', counts }
  const hourly = ratioText(pool(settle.map((r) => r.hourlyPairs)), pool(on.map((r) => r.hourlyPairs)))
  const homes = ratioText(daily(settle, (d) => d.homePairs), daily(on, (d) => d.homePairs))
  return { ...base, value: ratioText(a, b), verdict: judge(meanOf(a) / meanOf(b) <= 0.9), counts: `${counts}; hourly ${hourly}; homes ${homes}` }
}

export function rowC6(on: readonly RunResult[]): Row {
  const base = { id: 'C6', metric: 'Second-hand facts confirmed / told', threshold: 'reported only (D-114)' }
  const told = sum(on, (r) => r.told.secondHand)
  const confirmed = sum(on, (r) => r.confirmed.secondHand)
  const direct = `${sum(on, (r) => r.confirmed.direct)}/${sum(on, (r) => r.told.direct)}`
  const counts = `${confirmed}/${told}; direct ${direct}; seeds with any told ${on.filter((r) => r.told.secondHand > 0).length}`
  if (told === 0) return { ...base, value: '-', verdict: 'no data', counts }
  return { ...base, value: percent(confirmed / told), verdict: 'reported', counts }
}

export function rowC7(on: readonly RunResult[], off: readonly RunResult[]): Row {
  const [a, b] = [sum(on, starved), sum(off, starved)]
  const p = permutationP(on.map((run, i) => starved(run) - starved(off[i]!)))
  return { id: 'C7', metric: 'Hunger and thirst deaths, on against off', value: `${a} / ${b}, p ${p.toFixed(3)}`, threshold: 'fails if higher and p < 0.05', verdict: judge(a <= b || p >= 0.05), counts: `on hunger ${sum(on, (r) => r.deaths.hunger)} thirst ${sum(on, (r) => r.deaths.thirst)}; off hunger ${sum(off, (r) => r.deaths.hunger)} thirst ${sum(off, (r) => r.deaths.thirst)}` }
}

export function rowsC8(on: readonly RunResult[], off: readonly RunResult[]): Row[] {
  const measures: [string, string, (run: RunResult) => number][] = [
    ['C8a', 'Births', (r) => r.births],
    ['C8b', 'Alive at end', (r) => r.aliveAtEnd],
    ['C8c', 'Conversations', (r) => r.conversations],
  ]
  return measures.map(([id, metric, pick]) => {
    const [a, b] = [sum(on, pick), sum(off, pick)]
    return { id, metric: `${metric}, on / off`, value: (a / b).toFixed(3), threshold: '>= 0.9; 0.85 to 0.95 extends to 80 seeds', verdict: survival(a, b, on.length), counts: `${a} / ${b}` }
  })
}

/** Throws unless the arms cover the same seeds in the same order. */
function checkPaired(arms: Arms): void {
  const seeds = (runs: readonly RunResult[]) => runs.map((r) => r.spec.seed).join(',')
  for (const runs of [arms.on, arms.settle ?? arms.off]) {
    if (seeds(runs) !== seeds(arms.off)) throw new Error('the arms do not cover the same seeds')
  }
}

/** On `hard`, section 12 reports these rows and never requires them. */
const REPORTED_ON_HARD: ReadonlySet<string> = new Set(['C2', 'C3', 'C4', 'C5'])

/** Rows C2 to C8 for one preset. C5 only with the third arm. */
export function judgeArms(arms: Arms, preset: 'normal' | 'hard' = 'normal'): Row[] {
  checkPaired(arms)
  const { off, on, settle } = arms
  const rows = [rowC2(on), rowC3(on), rowC4(on), ...(settle ? [rowC5(settle, on)] : []), rowC6(on), rowC7(on, off), ...rowsC8(on, off)]
  if (preset === 'normal') return rows
  return rows.map((row): Row => (REPORTED_ON_HARD.has(row.id) ? { ...row, verdict: 'reported' } : row))
}

/** C10: 50 founders against 30, communities on, the same seeds. The 8 of 10 seeds scale with the seed count. */
export function rowsC10(fifty: readonly RunResult[], thirty: readonly RunResult[]): Row[] {
  const enough = fifty.filter((run) => dayOf(run, 20).groupSizes.length >= 3).length
  const [a, b] = [fifty, thirty].map((runs) => ({ deaths: sum(runs, starved), days: sum(runs, (r) => r.humanDays) })) as [{ deaths: number; days: number }, { deaths: number; days: number }]
  const [rateA, rateB] = [a.deaths / a.days, b.deaths / b.days]
  return [
    { id: 'C10a', metric: '50 founders: seeds with 3+ groups at day 20', value: `${enough}/${fifty.length}`, threshold: '>= 8 of 10', verdict: judge(enough >= 0.8 * fifty.length), counts: fifty.map((r) => dayOf(r, 20).groupSizes.length).join(' ') },
    { id: 'C10b', metric: 'Hunger and thirst deaths per human-day, 50 / 30', value: `${rateA.toFixed(5)} / ${rateB.toFixed(5)}`, threshold: '50 not above 30', verdict: judge(rateA <= rateB), counts: `${a.deaths} in ${a.days.toFixed(0)} / ${b.deaths} in ${b.days.toFixed(0)} human-days` },
  ]
}

/** What section 12 asks to report but never requires. */
export function reported(runs: readonly RunResult[]): Record<string, unknown> {
  const total = <K extends string>(pick: (r: RunResult) => Record<K, number>) => {
    const keys = Object.keys(pick(runs[0]!)) as K[]
    return Object.fromEntries(keys.map((key) => [key, sum(runs, (r) => pick(r)[key])]))
  }
  return {
    groups: total((r) => r.groups),
    seedsWithoutAnyGroup: runs.filter((r) => r.firstGroupTick === null).map((r) => r.spec.seed),
    seedsWithoutGroupAtEnd: runs.filter((r) => (r.days.at(-1)?.groupSizes.length ?? 0) === 0).map((r) => r.spec.seed),
    relayFates: total((r) => r.relayFates),
    deaths: total((r) => r.deaths),
    humanDays: Math.round(sum(runs, (r) => r.humanDays)),
    completedConversations: sum(runs, (r) => r.completedConversations),
  }
}
