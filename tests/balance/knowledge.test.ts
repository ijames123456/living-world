import { describe, expect, it } from 'vitest'
import { measureSeed, summarize } from './metrics'

/**
 * Balance run for V2 knowledge transfer (seeds 0 to 19, 10 000 ticks). Slow, so it runs only
 * with `BALANCE=1 npx vitest run tests/balance`. Set `BALANCE_OUT=file.json` to save the numbers; the band checks
 * are added when the feature lands (T-028).
 */
// The project has no Node types (no `@types/node`), so declare the little this file uses.
declare const process: { env: Record<string, string | undefined> }
const enabled = process.env.BALANCE === '1'

describe.skipIf(!enabled)('balance baseline', () => {
  it('measures M1 to M5 over 20 seeds x 10 000 ticks', { timeout: 600_000 }, async () => {
    const results = Array.from({ length: 20 }, (_, seed) => measureSeed(seed, 10_000))
    const summary = summarize(results)
    const text = JSON.stringify({ summary, results }, null, 2)
    // Set BALANCE_OUT to a file path to keep the numbers; vitest hides console output.
    const out = process.env.BALANCE_OUT
    if (out) {
      const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as {
        writeFileSync(path: string, text: string): void
      }
      fs.writeFileSync(out, text)
    }
    expect(summary.seeds).toBe(20)
    expect(summary.seedsReachedZero).toBe(0)
  })
})

describe('balance metrics', () => {
  it('is deterministic for one seed', () => {
    expect(measureSeed(3, 300)).toEqual(measureSeed(3, 300))
  })
})
