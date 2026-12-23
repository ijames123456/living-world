import { describe, expect, it } from 'vitest'
import { compareStrings } from '../../src/shared/utils/compare'

// T-053: the inventory of every Thai fragment in src. Moving text between files keeps this
// snapshot; changing a word breaks it, and new wording needs the owner's review (AGENTS.md, Thai text).
const SOURCES = import.meta.glob<string>('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })

describe('Thai text inventory', () => {
  it('keeps every Thai fragment unchanged', () => {
    const counts = new Map<string, number>()
    for (const fragment of Object.values(SOURCES).flatMap((source) => source.match(/[\u0E00-\u0E7F]+/g) ?? [])) {
      counts.set(fragment, (counts.get(fragment) ?? 0) + 1)
    }
    // Counted, so changing one use of a word into another word that already exists still fails.
    const lines = [...counts].map(([fragment, count]) => `${fragment} x${count}`)
    lines.sort(compareStrings)
    expect(lines).toMatchSnapshot()
  })
  it('keeps Thai only in the Thai message file', () => {
    const elsewhere = Object.entries(SOURCES).filter(([path, source]) => !path.endsWith('/i18n/th.ts') && /[\u0E00-\u0E7F]/.test(source))
    expect(elsewhere.map(([path]) => path)).toEqual([])
  })
})
