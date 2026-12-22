import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { DeathCause, WorldState } from '../../src/simulation/engine/types'

/**
 * Measures `ai.restShelterSteps` (reach of the walk to rest; the build reach `maxShelterSteps` stays 25) in shipped New Game worlds (wolves and
 * population on, flags as shipped). Skipped unless `BALANCE_REACH=1`:
 *   BALANCE_REACH=1 BALANCE_STEPS=50 BALANCE_PRESET=normal BALANCE_SEEDS=0-9 BALANCE_OUT=out.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/shelterReach.balance.ts
 * `BALANCE_STEPS` absent keeps the shipped value.
 */
declare const process: { env: Record<string, string | undefined> }
declare const performance: { now(): number }

interface Fs {
  writeFileSync(path: string, text: string): void
}

export interface ReachMetrics {
  seed: number
  steps: number
  humanTicks: number
  restOutdoor: number
  restInside: number
  /** Human ticks walking to a shelter to rest (rest with a path left). */
  walkToRest: number
  bites: number
  births: number
  built: number
  deaths: Partial<Record<DeathCause, number>>
  sheltersAtEnd: number
  /** Mean over shelters of the distance to the nearest other shelter (Manhattan), at the end. */
  meanNearestShelter: number
  aliveAtEnd: number
  tickMs: number
}

function nearestSpread(world: WorldState): number {
  const list = Object.values(world.structures)
  if (list.length < 2) return 0
  let total = 0
  for (const a of list) {
    let best = Infinity
    for (const b of list) if (a !== b) best = Math.min(best, Math.abs(a.pos.x - b.pos.x) + Math.abs(a.pos.y - b.pos.y))
    total += best
  }
  return total / list.length
}

function measure(seed: number, ticks: number, preset: PresetId, steps: number | undefined): ReachMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  if (steps !== undefined) sim.ai.restShelterSteps = steps
  const world = createWorld({ seed, sim })
  const m: ReachMetrics = {
    seed, steps: sim.ai.restShelterSteps ?? sim.ai.maxShelterSteps, humanTicks: 0, restOutdoor: 0, restInside: 0, walkToRest: 0, bites: 0,
    births: 0, built: 0, deaths: {}, sheltersAtEnd: 0, meanNearestShelter: 0, aliveAtEnd: 0, tickMs: 0,
  }
  let elapsed = 0
  for (let i = 0; i < ticks; i++) {
    const start = performance.now()
    const { events } = tick(world)
    elapsed += performance.now() - start
    for (const e of events) {
      if (e.type === 'human.died') m.deaths[e.data.cause] = (m.deaths[e.data.cause] ?? 0) + 1
      else if (e.type === 'structure.built') m.built++
      else if (e.type === 'human.attacked') m.bites++
      else if (e.type === 'human.born') m.births++
    }
    for (const h of Object.values(world.humans)) {
      m.humanTicks++
      const { kind, workTicks, targetId, path } = h.activity
      if (kind !== 'rest') continue
      if (workTicks === 0) {
        if (path.length > 0) m.walkToRest++
      } else if (targetId === null) m.restOutdoor++
      else m.restInside++
    }
  }
  m.sheltersAtEnd = Object.keys(world.structures).length
  m.meanNearestShelter = nearestSpread(world)
  m.aliveAtEnd = Object.keys(world.humans).length
  m.tickMs = elapsed / ticks
  return m
}

describe.runIf(process.env.BALANCE_REACH === '1')('shelter reach', () => {
  it('measures', { timeout: 24 * 3_600_000 }, async () => {
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs
    const [first, last] = (process.env.BALANCE_SEEDS ?? '0-9').split('-').map(Number)
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const steps = process.env.BALANCE_STEPS ? Number(process.env.BALANCE_STEPS) : undefined
    const results: ReachMetrics[] = []
    for (let seed = first!; seed <= last!; seed++) {
      results.push(measure(seed, ticks, preset, steps))
      if (process.env.BALANCE_OUT) fs.writeFileSync(process.env.BALANCE_OUT, JSON.stringify({ preset, results }, null, 2))
    }
    expect(results.length).toBeGreaterThan(0)
  })
})
