import { describe, expect, it } from 'vitest'
import { saveWorld, type SaveStore } from '../../src/app/saveGame'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { DeathCause, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'

/**
 * T-043 step D2: multi-generation balance (acceptance metrics M3 to M6 and M8 of
 * `docs/architecture/V2_POPULATION_GENERATIONS.md` section 15). Reads the world from outside and
 * changes no rule. World: the New Game config of the preset (`toSimConfig(normalizeOptions(...))`),
 * so population, generations and wolves (6, damage 30) are all on. Skipped unless
 * `BALANCE_GENERATIONS=1`, so `npm run balance` is unchanged:
 *   BALANCE_GENERATIONS=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-9 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/generations.balance.ts
 * Other env: `BALANCE_TICKS` (default 43 200; M6 uses 100 800), `BALANCE_STOP_AFTER_CAP=n` (stop a run after n ticks with the population within 2 of `maxPopulation`, for M8).
 *
 * M4 counts children (generation 2 or later) born at least `adultAgeTicks` before the run ends, so
 * each had time to grow up. A child is grown when it lived to `adultAgeTicks`. M8 timing is wall
 * clock: run it alone, never next to another process, and read it as a value of this machine.
 */
declare const process: { env: Record<string, string | undefined> }
declare const performance: { now(): number }

interface Fs {
  writeFileSync(path: string, text: string): void
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

const TIMING_TICK = 4_000
const TIMING_HALF_WINDOW = 500

export interface TimingStats {
  ticks: number
  meanMs: number
  p99Ms: number
  meanPopulation: number
}

export interface Generation2Structure {
  founderWomen: number
  founderMen: number
  women: number
  men: number
  /** Distinct (mother, father) couples that had a generation 2 child. */
  couples: number
  /** Woman and man of generation 2 who share no parent. */
  nonKinPairs: number
}

export interface GenerationMetrics {
  seed: number
  ticks: number
  /** Highest generation of anyone born, and the tick of the first birth of generation 3 (null if none). */
  maxGeneration: number
  generation3Tick: number | null
  /** M4: children born early enough to grow up, and how many did. */
  eligibleChildren: number
  grownChildren: number
  /** M5: first tick with nobody alive, or null. */
  extinctTick: number | null
  aliveAtEnd: number
  peakPopulation: number
  everBorn: number
  /** M3 diagnosis: who the second generation is, and who of them may pair (B7 kin rule of `birth.ts`). */
  generation2: Generation2Structure
  deaths: Record<DeathCause, number>
  /** M8: the window around tick 4 000, and the whole run. */
  windowAt4000: TimingStats
  whole: TimingStats
  /** Ticks with at least `maxPopulation - 2` alive (M8 targeted 30 under the old cap; New Game now caps at 50), and the save size at the first of them. */
  nearCap: TimingStats
  saveBytesNearCap: number
  nearCapFirstTick: number | null
  /** Save size as JSON characters, at tick 4 000 and at the end. */
  saveBytesAt4000: number
  saveBytesAtEnd: number
}

function seedRange(text: string | undefined): number[] {
  if (text?.includes(',')) return text.split(',').map(Number)
  const [first, last] = text ? text.split('-').map(Number) : [0, 19]
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

/** Size of what `saveWorld` hands to the store, as JSON characters. */
async function saveBytes(world: WorldState): Promise<number> {
  let size = 0
  const store: SaveStore = {
    get: async () => undefined,
    put: async (_key, value) => {
      size = JSON.stringify(value).length
    },
    delete: async () => undefined,
  }
  await saveWorld(store, world)
  return size
}

function stats(ms: number[], population: number[]): TimingStats {
  const sorted = [...ms].sort((a, b) => a - b)
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const n = ms.length
  return {
    ticks: n,
    meanMs: n === 0 ? 0 : sum(ms) / n,
    p99Ms: n === 0 ? 0 : sorted[Math.min(n - 1, Math.floor(n * 0.99))]!,
    meanPopulation: n === 0 ? 0 : sum(population) / n,
  }
}

function generation2Structure(world: WorldState): Generation2Structure {
  const records = Object.values(world.population!.records)
  const second = records.filter((record) => record.generation === 2)
  const founders = records.filter((record) => record.generation === 1)
  const women = second.filter((record) => record.sex === 'female')
  const men = second.filter((record) => record.sex === 'male')
  const shareParent = (a: (typeof second)[number], b: (typeof second)[number]) =>
    (a.motherId !== null && a.motherId === b.motherId) || (a.fatherId !== null && a.fatherId === b.fatherId)
  let nonKinPairs = 0
  for (const woman of women) for (const man of men) if (!shareParent(woman, man)) nonKinPairs++
  return {
    founderWomen: founders.filter((record) => record.sex === 'female').length,
    founderMen: founders.filter((record) => record.sex === 'male').length,
    women: women.length,
    men: men.length,
    couples: new Set(second.map((record) => `${record.motherId}|${record.fatherId}`)).size,
    nonKinPairs,
  }
}

function lifeMetrics(world: WorldState, ticks: number) {
  const adultAge = world.config.population!.adultAgeTicks
  const deaths: Record<DeathCause, number> = { old_age: 0, hunger: 0, thirst: 0, wolf: 0, removed: 0 }
  let maxGeneration = 1
  let generation3Tick: number | null = null
  let eligibleChildren = 0
  let grownChildren = 0
  const records = Object.values(world.population!.records)
  for (const record of records) {
    maxGeneration = Math.max(maxGeneration, record.generation)
    if (record.generation >= 3 && (generation3Tick === null || record.bornTick < generation3Tick)) generation3Tick = record.bornTick
    if (record.cause !== null) deaths[record.cause]++
    if (record.generation < 2 || record.bornTick > ticks - adultAge) continue
    eligibleChildren++
    if (record.diedTick === null || record.diedTick - record.bornTick >= adultAge) grownChildren++
  }
  return { deaths, maxGeneration, generation3Tick, eligibleChildren, grownChildren, everBorn: records.filter((r) => r.generation >= 2).length }
}

async function measure(seed: number, ticks: number, preset: PresetId): Promise<GenerationMetrics> {
  const world = createWorld({ seed, sim: toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] })) })
  const allMs: number[] = []
  const allPopulation: number[] = []
  const windowMs: number[] = []
  const windowPopulation: number[] = []
  let extinctTick: number | null = null
  let peakPopulation = 0
  let saveBytesAt4000 = 0
  const capMs: number[] = []
  const capPopulation: number[] = []
  let saveBytesNearCap = 0
  let nearCapFirstTick: number | null = null
  const nearCapFloor = world.config.population!.maxPopulation - 2
  const stopAfter = Number(process.env.BALANCE_STOP_AFTER_CAP) || Infinity
  for (let i = 0; i < ticks; i++) {
    const start = performance.now()
    tick(world)
    const ms = performance.now() - start
    const alive = listHumans(world).length
    allMs.push(ms)
    allPopulation.push(alive)
    peakPopulation = Math.max(peakPopulation, alive)
    if (alive === 0 && extinctTick === null) extinctTick = world.tick
    if (Math.abs(world.tick - TIMING_TICK) <= TIMING_HALF_WINDOW) {
      windowMs.push(ms)
      windowPopulation.push(alive)
    }
    if (world.tick === TIMING_TICK) saveBytesAt4000 = await saveBytes(world)
    if (alive >= nearCapFloor) {
      if (nearCapFirstTick === null) {
        nearCapFirstTick = world.tick
        saveBytesNearCap = await saveBytes(world)
      }
      capMs.push(ms)
      capPopulation.push(alive)
      if (capMs.length >= stopAfter) break
    }
  }
  return {
    seed,
    ticks,
    ...lifeMetrics(world, ticks),
    generation2: generation2Structure(world),
    extinctTick,
    aliveAtEnd: listHumans(world).length,
    peakPopulation,
    windowAt4000: stats(windowMs, windowPopulation),
    whole: stats(allMs, allPopulation),
    nearCap: stats(capMs, capPopulation),
    saveBytesNearCap,
    nearCapFirstTick,
    saveBytesAt4000,
    saveBytesAtEnd: await saveBytes(world),
  }
}

describe.runIf(process.env.BALANCE_GENERATIONS === '1')('generations and population (T-043 D2)', () => {
  it('measures M3 to M6 and M8', { timeout: 24 * 3_600_000 }, async () => {
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results: GenerationMetrics[] = []
    for (const seed of seedRange(process.env.BALANCE_SEEDS)) results.push(await measure(seed, ticks, preset))
    const out = process.env.BALANCE_OUT
    if (out) (await loadFs()).writeFileSync(out, JSON.stringify({ preset, ticks, results }, null, 2))
    expect(results.length).toBeGreaterThan(0)
  })
})
