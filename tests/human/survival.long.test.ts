import { describe, expect, it } from 'vitest'
import { distance } from '../../src/shared/utils/grid'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { listHumans } from '../../src/simulation/selectors'

describe('long run', () => {
  it('keeps everyone fed, watered and rested for 10 000 ticks', () => {
    // 5 seeds keep this near a minute on a 256 x 256 map. A longer check of 40 seeds
    // is run by hand when the AI or the balance changes.
    const SEEDS = 5
    const TICKS = 10_000
    const stats = new Map<string, { away: number; food: number }>()
    const worst = { water: 0, energy: 0 }
    const failures: string[] = []

    for (let seed = 0; seed < SEEDS; seed++) {
      const world = createWorld({ seed })
      const home = Object.values(world.structures)[0]!
      const centre = { x: home.pos.x + 1, y: home.pos.y + 1 }
      const critical = new Map<string, { water: number; energy: number }>()
      for (let t = 0; t < TICKS; t++) {
        tick(world)
        for (const { id, identity, needs, status, position, inventory } of listHumans(world)) {
          const count = critical.get(id) ?? { water: 0, energy: 0 }
          critical.set(id, count)
          if (status.critical.includes('hunger') || status.critical.includes('thirst')) count.water++
          if (status.critical.includes('energy')) count.energy++
          const total = stats.get(identity.archetype) ?? { away: 0, food: 0 }
          stats.set(identity.archetype, total)
          total.away += distance(world.map, position, centre)
          total.food += inventory.food
          const inRange = Object.values(needs).every((v) => v >= 0 && v <= 100)
          if (!inRange || needs.hunger === 0 || needs.thirst === 0) {
            failures.push(`seed ${seed} tick ${t} ${id}`)
          }
        }
      }
      for (const count of critical.values()) {
        worst.water = Math.max(worst.water, count.water / TICKS)
        worst.energy = Math.max(worst.energy, count.energy / TICKS)
      }
    }

    const perTick = (archetype: string) => {
      const { away, food } = stats.get(archetype)!
      return { away: away / (SEEDS * TICKS), food: food / (SEEDS * TICKS) }
    }
    console.log({ worst, explorer: perTick('explorer'), settler: perTick('settler') })
    expect(failures.slice(0, 5)).toEqual([])
    expect(worst.water).toBeLessThan(0.05)
    expect(worst.energy).toBeLessThan(0.1)
    // Once water is known, the home range grows with curiosity (D-049), so explorers
    // range far from home and settlers stay near it.
    expect(perTick('explorer').away).toBeGreaterThanOrEqual(3 * perTick('settler').away)
    expect(perTick('settler').food).toBeGreaterThan(perTick('explorer').food)
  }, 600_000)
})
