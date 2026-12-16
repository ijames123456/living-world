import { describe, expect, it } from 'vitest'
import { toIndex } from '../../src/shared/utils/grid'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { listHumans } from '../../src/simulation/selectors'

describe('knowledge boundary', () => {
  it('never targets a tile or place missing from memory', () => {
    const violations: string[] = []
    // Ticks on a 256 x 256 map cost about 1 ms, so this uses fewer seeds than on 64 x 64.
    for (let seed = 0; seed < 5; seed++) {
      const world = createWorld({ seed })
      for (let t = 0; t < 3000; t++) {
        tick(world)
        for (const human of listHumans(world)) {
          const { kind, target, targetId } = human.activity
          const unknownTile = target && human.memory.tiles[toIndex(world.map, target)] === null
          // Socialize and converse aim at a remembered human, everything else at a place.
          const aimsAtHuman = kind === 'socialize' || kind === 'converse'
          const known = aimsAtHuman ? human.memory.humans : human.memory.places
          const unknownTarget = targetId && !known[targetId]
          if (unknownTile || unknownTarget) violations.push(`seed ${seed} tick ${t} ${human.id}`)
        }
      }
    }
    expect(violations).toEqual([])
  }, 120_000)
})
