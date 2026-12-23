import { saveFile } from '../../src/app/saveSchema'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createWorld, type WorldConfig } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'

/** Tick cost and save size of a New Game world (V3_COMMUNITIES.md section 13, step 1). */

/** The measured ticks are `fromTick + 1` to `toTick`; the ticks before them warm the JIT up. */
export interface Window {
  fromTick: number
  toTick: number
}

export interface TickCost {
  meanMs: number
  p99Ms: number
  /** UTF-8 bytes of the save as JSON at `toTick`, and of its gzip (the exported file). */
  saveBytes: number
  gzipBytes: number
  alive: number
}

/** New Game config with more founders than the dialog allows; the population cap stays. */
export function costConfig(seed: number, preset: PresetId, humans: number): Required<WorldConfig> {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  sim.humanCount = humans
  return { seed, sim }
}

/** Nearest-rank percentile; `share` is 0 to 1. */
export function percentile(values: readonly number[], share: number): number {
  if (values.length === 0) throw new Error('percentile of no values')
  const sorted = values.toSorted((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(share * sorted.length) - 1)]!
}

/** Runs a world to `toTick` and times each tick of the window. Timing never touches the world. */
export function runTimed(config: WorldConfig, window: Window): { world: WorldState; times: number[] } {
  if (window.toTick <= window.fromTick) throw new Error(`empty window ${window.fromTick}-${window.toTick}`)
  const world = createWorld(config)
  const times: number[] = []
  while (world.tick < window.toTick) {
    const start = performance.now()
    tick(world)
    if (world.tick > window.fromTick) times.push(performance.now() - start)
  }
  return { world, times }
}

async function gzipBytes(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return (await new Response(stream).arrayBuffer()).byteLength
}

export async function measureTickCost(config: WorldConfig, window: Window): Promise<TickCost> {
  const { world, times } = runTimed(config, window)
  const json = JSON.stringify(saveFile(world))
  return {
    meanMs: times.reduce((sum, ms) => sum + ms, 0) / times.length,
    p99Ms: percentile(times, 0.99),
    saveBytes: new TextEncoder().encode(json).byteLength,
    gzipBytes: await gzipBytes(json),
    alive: Object.keys(world.humans).length,
  }
}
