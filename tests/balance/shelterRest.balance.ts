import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { DeathCause, WorldState } from '../../src/simulation/engine/types'

/**
 * T-043 C4a measurement (V2_POPULATION_GENERATIONS.md, A7): where humans rest with the
 * `ai.buildWithoutReachableShelter` flag off and on, New Game worlds (population on).
 * Skipped unless `BALANCE_REST=1`, so `npm run balance` is unchanged. One process per part:
 *   BALANCE_REST=1 BALANCE_PRESET=normal BALANCE_REST_FLAG=on BALANCE_SEEDS=0-4 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/shelterRest.balance.ts
 * `BALANCE_REST_FLAG=on` (the default) turns the flag on, `off` deletes it; `toSimConfig` leaves it off. `BALANCE_TICKS` defaults to 43 200.
 * `BALANCE_FROM` (file paths, one per line) skips the run and writes the summary of those parts.
 */
declare const process: { env: Record<string, string | undefined> }
declare const performance: { now(): number }

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string
  writeFileSync(path: string, text: string): void
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

export interface RestMetrics {
  seed: number
  ticks: number
  /** Human ticks resting outside a shelter, past the first rest tick. */
  restOutdoor: number
  /** Human ticks resting inside a shelter, past the first rest tick. */
  restInside: number
  /** Human ticks alive. */
  humanTicks: number
  humansEver: number
  /** Humans that never rested inside a shelter while alive. */
  neverSheltered: number
  deaths: Partial<Record<DeathCause, number>>
  sheltersAtEnd: number
  built: number
  /** Wood picked up by humans: the sum of every rise of `inventory.wood`. */
  woodChopped: number
  /** Wood spent on shelters: `built` times `buildWoodCost`. */
  woodSpent: number
  aliveAtEnd: number
  maxShelters: number
  /** Most shelters standing at any tick. */
  peakShelters: number
  tickMs: number
}

function seedRange(text: string | undefined): number[] {
  const [first, last] = text ? text.split('-').map(Number) : [0, 19]
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

/** Rest and wood counts of the humans alive this tick. */
function countHumans(world: WorldState, m: RestMetrics, seen: Map<string, { wood: number; sheltered: boolean }>): void {
  for (const human of Object.values(world.humans)) {
    let state = seen.get(human.id)
    if (!state) {
      state = { wood: human.inventory.wood, sheltered: false }
      seen.set(human.id, state)
    }
    m.humanTicks++
    if (human.inventory.wood > state.wood) m.woodChopped += human.inventory.wood - state.wood
    state.wood = human.inventory.wood
    const { kind, workTicks, targetId } = human.activity
    if (kind !== 'rest' || workTicks === 0) continue
    if (targetId === null) m.restOutdoor++
    else {
      m.restInside++
      state.sheltered = true
    }
  }
}

function measure(seed: number, ticks: number, preset: PresetId, flag: boolean): RestMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  // The C4a measurement, without wolves (T-043 C4).
  delete sim.wolves
  if (flag) sim.ai.buildWithoutReachableShelter = true
  else delete sim.ai.buildWithoutReachableShelter
  const world = createWorld({ seed, sim })
  const m: RestMetrics = {
    seed, ticks, restOutdoor: 0, restInside: 0, humanTicks: 0, humansEver: 0, neverSheltered: 0,
    deaths: {}, sheltersAtEnd: 0, built: 0, woodChopped: 0, woodSpent: 0, aliveAtEnd: 0,
    maxShelters: sim.maxShelters, peakShelters: 0, tickMs: 0,
  }
  const seen = new Map<string, { wood: number; sheltered: boolean }>()
  let elapsed = 0
  for (let i = 0; i < ticks; i++) {
    const start = performance.now()
    const { events } = tick(world)
    elapsed += performance.now() - start
    for (const event of events) {
      if (event.type === 'human.died') m.deaths[event.data.cause] = (m.deaths[event.data.cause] ?? 0) + 1
      else if (event.type === 'structure.built') m.built++
    }
    countHumans(world, m, seen)
    m.peakShelters = Math.max(m.peakShelters, Object.keys(world.structures).length)
  }
  m.humansEver = seen.size
  m.neverSheltered = [...seen.values()].filter((s) => !s.sheltered).length
  m.sheltersAtEnd = Object.keys(world.structures).length
  m.woodSpent = m.built * sim.actions.buildWoodCost
  m.aliveAtEnd = Object.keys(world.humans).length
  m.tickMs = elapsed / ticks
  return m
}

/** Totals over seeds; shares are of all rest ticks and of all human ticks. */
export function summarizeRest(results: RestMetrics[]) {
  const sum = (pick: (r: RestMetrics) => number) => results.reduce((a, r) => a + pick(r), 0)
  const rest = sum((r) => r.restOutdoor + r.restInside)
  const death = (cause: DeathCause) => sum((r) => r.deaths[cause] ?? 0)
  return {
    seeds: results.length,
    outdoorRestShare: sum((r) => r.restOutdoor) / Math.max(1, rest),
    outdoorRestOfAllTicks: sum((r) => r.restOutdoor) / Math.max(1, sum((r) => r.humanTicks)),
    insideRestOfAllTicks: sum((r) => r.restInside) / Math.max(1, sum((r) => r.humanTicks)),
    humansEver: sum((r) => r.humansEver),
    neverSheltered: sum((r) => r.neverSheltered),
    hungerDeaths: death('hunger'),
    thirstDeaths: death('thirst'),
    oldAgeDeaths: death('old_age'),
    meanSheltersAtEnd: sum((r) => r.sheltersAtEnd) / Math.max(1, results.length),
    worstPeakShelters: Math.max(...results.map((r) => r.peakShelters)),
    maxShelters: Math.max(...results.map((r) => r.maxShelters)),
    built: sum((r) => r.built),
    woodChopped: sum((r) => r.woodChopped),
    woodSpent: sum((r) => r.woodSpent),
    aliveAtEnd: sum((r) => r.aliveAtEnd),
    meanTickMs: sum((r) => r.tickMs) / Math.max(1, results.length),
  }
}

describe.runIf(process.env.BALANCE_REST === '1')('shelter rest (T-043 C4a)', () => {
  it('measures rest outdoors and in shelters', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const from = process.env.BALANCE_FROM
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const flag = process.env.BALANCE_REST_FLAG !== 'off'
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results: RestMetrics[] = from
      ? from
          .split('\n')
          .flatMap((file) => (JSON.parse(fs.readFileSync(file, 'utf8')) as { results: RestMetrics[] }).results)
          .sort((a, b) => a.seed - b.seed)
      : seedRange(process.env.BALANCE_SEEDS).map((seed) => measure(seed, ticks, preset, flag))
    const text = JSON.stringify({ preset, flag, summary: summarizeRest(results), results }, null, 2)
    const out = process.env.BALANCE_OUT
    if (out) fs.writeFileSync(out, text)
    expect(results.length).toBeGreaterThan(0)
  })
})
