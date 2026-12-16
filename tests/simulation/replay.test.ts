import { describe, expect, it } from 'vitest'
import { replay, CONFIGS } from './commandScript'

describe('replay limits', () => {
  it('refuses a log that started later than tick 0', () => {
    const [, sim] = CONFIGS[0]!
    expect(() => replay(1, sim, { records: [], nextSeq: 1, since: 100 }, 200)).toThrow()
  })
})
