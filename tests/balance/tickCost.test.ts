import { describe, expect, it } from 'vitest'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { costConfig, measureTickCost, percentile, runTimed } from './tickCost'

const window = { fromTick: 20, toTick: 60 }

describe('tick cost harness', () => {
  it('leaves the same world as plain tick()', () => {
    const config = costConfig(1, 'normal', 50)
    const plain = createWorld(structuredClone(config))
    while (plain.tick < window.toTick) tick(plain)

    const { world, times } = runTimed(structuredClone(config), window)

    expect(world).toEqual(plain)
    expect(times).toHaveLength(window.toTick - window.fromTick)
  })

  it('takes 50 founders while the population cap stays', () => {
    const config = costConfig(1, 'normal', 50)

    expect(Object.keys(createWorld(config).humans)).toHaveLength(50)
    expect(config.sim.population!.maxPopulation).toBe(30)
  })

  it('reports cost and save size', async () => {
    const cost = await measureTickCost(costConfig(1, 'normal', 6), window)

    expect(cost.alive).toBe(6)
    expect(cost.p99Ms).toBeGreaterThan(0)
    expect(cost.gzipBytes).toBeLessThan(cost.saveBytes)
  })

  it('takes the nearest-rank percentile', () => {
    const values = Array.from({ length: 200 }, (_, i) => 200 - i)

    expect(percentile(values, 0.99)).toBe(198)
    expect(percentile([7], 0.99)).toBe(7)
  })
})
