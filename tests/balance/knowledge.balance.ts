import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { measureSeed, summarize } from './metrics'

/**
 * Balance run for V2 knowledge transfer (seeds 0 to 19, 10 000 ticks). Slow (about 5 minutes), so it
 * is not part of `npm test`: run `npm run balance`. Set `BALANCE_OUT=file.json` to save the numbers; the band checks (M1 to M7) apply to the knowledge-on run (T-028).
 */
// The project has no Node types (no `@types/node`), so declare the little this file uses.
declare const process: { env: Record<string, string | undefined> }

describe('balance baseline', () => {
  it('measures M1 to M7 over 20 seeds x 10 000 ticks', { timeout: 600_000 }, async () => {
    const knowledge = process.env.BALANCE_OFF !== '1'
    // BALANCE_NO_SHELTER=1 measures New Game worlds: no starting shelter, spawn anywhere (D-063).
    const startingShelter = process.env.BALANCE_NO_SHELTER !== '1'
    // BALANCE_PRESET=normal|hard measures the New Game screen's own config (6 humans, D-064).
    const preset = process.env.BALANCE_PRESET as PresetId | undefined
    const base = preset && toSimConfig(normalizeOptions({ ...PRESETS[preset] }))
    // BALANCE_NO_WRAP=1 gives a preset world hard edges, to compare with the joined map (D-075).
    if (base && process.env.BALANCE_NO_WRAP === '1') base.wrap = false
    const results = Array.from({ length: 20 }, (_, seed) =>
      measureSeed(seed, 10_000, knowledge, !preset && startingShelter, base),
    )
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
    // The bands were measured with a starting shelter; a New Game world is only reported.
    if (knowledge && startingShelter && !preset) {
      // Bands from V2_KNOWLEDGE_TRANSFER.md 11.1; baselines measured at 1834469 with the feature off.
      expect(summary.worstCriticalShare).toBeLessThanOrEqual(0.0082)
      expect(summary.conversationsTotal).toBeGreaterThanOrEqual(316)
      expect(summary.conversationsTotal).toBeLessThanOrEqual(474)
      expect(summary.exploredShare).toBeLessThanOrEqual(0.4166 * 1.15)
      expect(summary.exploreSeekShare.explorer).toBeGreaterThanOrEqual(0.3)
      expect(summary.exploreSeekShare.settler).toBeGreaterThanOrEqual(0.063 / 2)
      expect(summary.confirmShare).toBeGreaterThanOrEqual(0.05)
      expect(summary.confirmShare).toBeLessThanOrEqual(0.5)
      expect(summary.seedsWithConfirmed).toBeGreaterThanOrEqual(8)
    }
  })
})
