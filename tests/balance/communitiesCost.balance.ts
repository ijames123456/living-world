import { describe, expect, it, vi } from 'vitest'
import { PRESETS, type PresetId } from '../../src/app/newGameOptions'
import { saveFile } from '../../src/app/saveSchema'
import { COMMUNITIES_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { hashWorld } from './communities'
import { costConfig, percentile } from './tickCost'

/**
 * What communities cost (V3_COMMUNITIES.md section 12, C9): New Game worlds with communities off and
 * on, timed one after another. Skipped unless `BALANCE_COMMUNITY_COST=1`; run on a quiet machine:
 *   BALANCE_COMMUNITY_COST=1 BALANCE_OUT=cost.json npx vitest run \
 *     --config vitest.balance.config.ts tests/balance/communitiesCost.balance.ts
 * `BALANCE_SEEDS` (default 1,2,3,4,5), `BALANCE_HUMANS` (default 50), `BALANCE_PRESET` (default normal),
 * `BALANCE_WINDOWS` (default 3000-6000,14400-17400: the window of section 11, and one where groups
 * have formed). Times belong to the machine, so nothing is asserted.
 *
 * Community code is timed by wrapping the functions the tick enters it by: `communitySystem`,
 * `afterConversation`, `chooseRelays`, and `hearFact` for second-hand facts only. Not in it: the
 * check of `settle` in `settledHome`, and the source rank in `storeHeard`; both also run when off.
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  writeFileSync(path: string, text: string): void
}

/** Milliseconds spent in community code since the last reset, and calls made. */
const spent = vi.hoisted(() => {
  const total = { ms: 0, calls: 0 }
  const timed = <A extends unknown[], R>(run: (...args: A) => R, counts: (...args: A) => boolean = () => true) => (...args: A): R => {
    if (!counts(...args)) return run(...args)
    const start = performance.now()
    const result = run(...args)
    total.ms += performance.now() - start
    total.calls++
    return result
  }
  return { total, timed }
})

vi.mock('../../src/simulation/engine/systems/community', async (original) => {
  const real = await original<typeof import('../../src/simulation/engine/systems/community')>()
  return { ...real, communitySystem: spent.timed(real.communitySystem) }
})
vi.mock('../../src/simulation/social/groups', async (original) => {
  const real = await original<typeof import('../../src/simulation/social/groups')>()
  return { ...real, afterConversation: spent.timed(real.afterConversation) }
})
vi.mock('../../src/simulation/social/relay', async (original) => {
  const real = await original<typeof import('../../src/simulation/social/relay')>()
  return {
    ...real,
    chooseRelays: spent.timed(real.chooseRelays),
    hearFact: spent.timed(real.hearFact, (_world, _listener, heard) => heard.sourceId !== undefined),
  }
})

interface Row {
  humans: number
  seed: number
  arm: 'off' | 'on'
  window: string
  meanMs: number
  p99Ms: number
  communityMeanMs: number
  communityP99Ms: number
  communityMaxMs: number
  /** Community calls beyond the one `communitySystem` call of each tick. */
  conversationCalls: number
  saveBytes: number
  alive: number
  inGroup: number
  hash: string
}

const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** Times each tick up to `to`. The clock never touches the world. */
function timeWindow(world: WorldState, from: number, to: number) {
  while (world.tick < from) tick(world)
  const ticks: number[] = []
  const community: number[] = []
  spent.total.calls = 0
  while (world.tick < to) {
    spent.total.ms = 0
    const start = performance.now()
    tick(world)
    ticks.push(performance.now() - start)
    community.push(spent.total.ms)
  }
  return {
    meanMs: mean(ticks),
    p99Ms: percentile(ticks, 0.99),
    communityMeanMs: mean(community),
    communityP99Ms: percentile(community, 0.99),
    communityMaxMs: Math.max(...community),
    conversationCalls: spent.total.calls - ticks.length,
  }
}

function measureWorld(humans: number, seed: number, preset: PresetId, arm: Row['arm'], windows: string[]): Row[] {
  const config = costConfig(seed, preset, humans)
  delete config.sim.communities
  if (arm === 'on') config.sim.communities = { ...COMMUNITIES_CONFIG }
  const world = createWorld(config)
  return windows.map((window) => {
    const [from, to] = window.split('-').map(Number)
    const times = timeWindow(world, from!, to!)
    const people = Object.values(world.humans)
    return {
      humans, seed, arm, window, ...times,
      saveBytes: new TextEncoder().encode(JSON.stringify(saveFile(world))).byteLength,
      alive: people.length,
      inGroup: people.filter((h) => h.memory.group).length,
      hash: hashWorld(world),
    }
  })
}

describe.runIf(process.env.BALANCE_COMMUNITY_COST === '1')('communities cost', () => {
  it('measures community code, tick time and save size', { timeout: 0 }, async () => {
    const { env } = process
    const preset = (env.BALANCE_PRESET || 'normal') as PresetId
    if (!(preset in PRESETS)) throw new Error(`unknown BALANCE_PRESET: ${preset}`)
    const list = (text: string) => text.split(',').map(Number)
    const windows = (env.BALANCE_WINDOWS || '3000-6000,14400-17400').split(',')
    const rows: Row[] = []
    for (const humans of list(env.BALANCE_HUMANS || '50')) {
      for (const [i, seed] of list(env.BALANCE_SEEDS || '1,2,3,4,5').entries()) {
        // The arm that runs first changes from seed to seed, so drift of the machine evens out.
        const arms: Row['arm'][] = i % 2 ? ['on', 'off'] : ['off', 'on']
        for (const arm of arms) rows.push(...measureWorld(humans, seed, preset, arm, windows))
      }
    }
    const fixed = (row: Row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, k.endsWith('Ms') ? (v as number).toFixed(3) : v]))
    console.table(rows.map(fixed))
    if (env.BALANCE_OUT) {
      const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs
      fs.writeFileSync(env.BALANCE_OUT, JSON.stringify({ preset, rows }, null, 1))
    }
    expect(rows.length).toBeGreaterThan(0)
  })
})
