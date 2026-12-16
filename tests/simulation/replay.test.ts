import { describe, expect, it } from 'vitest'
import { replay, CONFIGS, liveRun } from './commandScript'

const TICKS = 2000
// 20 commands: one before every 100th tick. One more follows the last tick.
const EVERY = 100

describe.each(CONFIGS)('replay of a %s world', (_name, sim) => {
  it.each([1, 2, 7])('rebuilds seed %i from its Creator log', (seed) => {
    const live = liveRun(seed, sim, { ticks: TICKS, every: EVERY })
    expect(live.creator.records).toHaveLength(TICKS / EVERY + 1)
    expect(live.creator.records.at(-1)!.tick).toBe(TICKS)
    const again = replay(seed, sim, structuredClone(live.creator), TICKS)
    expect(JSON.stringify(again)).toBe(JSON.stringify(live))
  })
})

describe('replay limits', () => {
  it('refuses a log that started later than tick 0', () => {
    const [, sim] = CONFIGS[0]!
    expect(() => replay(1, sim, { records: [], nextSeq: 1, since: 100 }, 200)).toThrow()
  })
})
