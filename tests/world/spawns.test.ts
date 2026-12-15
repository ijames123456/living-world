import { describe, expect, it } from 'vitest'
import { createRng, deriveSeed } from '../../src/shared/rng/rng'
import { toIndex } from '../../src/shared/utils/grid'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { placeGroves, placeLakes, placeShelter, placeSpawns } from '../../src/simulation/world/structures'
import { generateTerrain } from '../../src/simulation/world/terrain'

describe('placeSpawns', () => {
  it('puts 30 humans on bare grass even with many lakes and groves', () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.humanCount = 30
    config.lake.count = 16
    config.groves.count = 64
    for (let seed = 1; seed <= 40; seed++) {
      const map = generateTerrain(seed, config)
      const layout = createRng(deriveSeed(seed, 'layout'))
      const shelter = placeShelter(layout, map, config)
      const lakes = placeLakes(layout, map, config, shelter)
      const bushes = placeGroves(
        layout,
        map,
        config,
        shelter,
        lakes.map((lake) => lake.centre),
      ).flat()
      const spawns = placeSpawns(layout, config, map, shelter, bushes)
      const bushIndexes = new Set(bushes.map((pos) => toIndex(map, pos)))

      expect(spawns, `seed ${seed}`).toHaveLength(30)
      expect(new Set(spawns.map((pos) => toIndex(map, pos))).size).toBe(30)
      for (const pos of spawns) {
        const index = toIndex(map, pos)
        expect(map.tiles[index], `seed ${seed}`).toBe('grass')
        expect(bushIndexes.has(index), `seed ${seed}`).toBe(false)
      }
    }
  })
})
