import { describe, expect, it } from 'vitest'
import { PRESETS, type PresetId } from '../../src/app/newGameOptions'
import { costConfig, measureTickCost, type TickCost } from './tickCost'

/**
 * Tick time and save size at 30 and 50 humans (V3_COMMUNITIES.md sections 11 and 13, step 1).
 * Skipped unless `BALANCE_COST=1`; run on a quiet machine:
 *   BALANCE_COST=1 npx vitest run --config vitest.balance.config.ts tests/balance/tickCost.balance.ts
 * `BALANCE_SEEDS` (default 1-5), `BALANCE_HUMANS` (default 30,50), `BALANCE_PRESET` (default
 * normal), `BALANCE_FROM_TICK` and `BALANCE_TICKS` (default 3000 to 6000), `BALANCE_OUT` (JSON file).
 * The section 11 gate is printed, not asserted: times belong to the machine.
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  writeFileSync(path: string, text: string): void
}

/** Section 11 limits by human count; a save limit is in bytes. */
const GATE: Record<number, { meanMs: number; p99Ms: number; saveBytes: number }> = {
  30: { meanMs: 10, p99Ms: 25, saveBytes: 3_000_000 },
  50: { meanMs: 15, p99Ms: 35, saveBytes: 5_000_000 },
}

interface Row extends TickCost {
  seed: number
  humans: number
}

function numbers(text: string): number[] {
  const list = text.split(',').flatMap((part) => {
    const [from, to = from] = part.split('-').map(Number)
    return Array.from({ length: to! - from! + 1 }, (_, i) => from! + i)
  })
  if (list.length === 0 || list.some((n) => !Number.isInteger(n))) throw new Error(`bad number list: ${text}`)
  return list
}

function presetOf(name: string): PresetId {
  if (!(name in PRESETS)) throw new Error(`unknown BALANCE_PRESET: ${name}`)
  return name as PresetId
}

function verdict(row: Row): string {
  const gate = GATE[row.humans]
  if (!gate) return '-'
  return row.meanMs <= gate.meanMs && row.p99Ms <= gate.p99Ms && row.saveBytes <= gate.saveBytes ? 'pass' : 'fail'
}

describe.runIf(process.env.BALANCE_COST === '1')('tick cost', () => {
  it('measures tick time and save size', { timeout: 0 }, async () => {
    const env = process.env
    const preset = presetOf(env.BALANCE_PRESET || 'normal')
    const window = { fromTick: Number(env.BALANCE_FROM_TICK || 3000), toTick: Number(env.BALANCE_TICKS || 6000) }
    const rows: Row[] = []
    for (const humans of numbers(env.BALANCE_HUMANS || '30,50')) {
      for (const seed of numbers(env.BALANCE_SEEDS || '1-5')) {
        // Runs one after another so that runs do not slow each other down.
        const cost = await measureTickCost(costConfig(seed, preset, humans), window)
        rows.push({ seed, humans, ...cost })
      }
    }
    console.table(rows.map((row) => ({ ...row, meanMs: row.meanMs.toFixed(1), p99Ms: row.p99Ms.toFixed(1), gate: verdict(row) })))
    if (env.BALANCE_OUT) {
      const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs
      fs.writeFileSync(env.BALANCE_OUT, JSON.stringify({ preset, window, rows }, null, 1))
    }
    expect(rows.length).toBeGreaterThan(0)
  })
})
