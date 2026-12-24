import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { packWorld } from '../../src/app/tileCodec'
import { manhattan, toIndex } from '../../src/shared/utils/grid'
import { REST_CONFIG, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { perceptionSystem } from '../../src/simulation/engine/systems/perception'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listStructures, listWolves } from '../../src/simulation/selectors'
import { contains } from '../../src/simulation/world/structures'

// T-043 C4 PR 2: wolves over long New Game runs.

function newGameWolves(seed: number): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.wolves = { ...structuredClone(WOLF_CONFIG), rest: structuredClone(REST_CONFIG) }
  return sim
}

function run(world: WorldState, ticks: number): SimEvent[] {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events
}

/** What a world without wolves would hold: the wolf keys taken out. */
function strip(world: WorldState): string {
  const copy = structuredClone(world)
  delete copy.wolves
  delete copy.wolfRng
  delete copy.config.wolves
  return JSON.stringify(copy)
}

describe('wolves over long runs (T-043 C4)', () => {
  it('walk only on grass outside shelters, one orthogonal step on even ticks', { timeout: 240_000 }, () => {
    const world = createWorld({ seed: 2, sim: newGameWolves(2) })
    for (let i = 0; i < 2000; i++) {
      const before = listWolves(world).map((wolf) => ({ ...wolf.pos }))
      tick(world)
      const structures = listStructures(world)
      listWolves(world).forEach((wolf, n) => {
        const step = manhattan(world.map, before[n]!, wolf.pos)
        expect(step).toBeLessThanOrEqual(world.tick % 2 === 0 ? 1 : 0)
        expect(world.map.tiles[toIndex(world.map, wolf.pos)]).toBe('grass')
        expect(structures.some((s) => contains(s, wolf.pos))).toBe(false)
      })
    }
  })

  it('leave deer, hunting and every stream as without wolves until the first bite', { timeout: 240_000 }, () => {
    const sim = newGameWolves(1)
    const on = createWorld({ seed: 1, sim })
    const offSim = structuredClone(sim)
    delete offSim.wolves
    const off = createWorld({ seed: 1, sim: offSim })
    let bitten = false
    for (let i = 1; i <= 3000 && !bitten; i++) {
      const { events } = tick(on)
      tick(off)
      for (const event of events) {
        if (event.type === 'human.hunted') expect(event.data.animalId.startsWith('wolf-')).toBe(false)
      }
      bitten = events.some((e) => e.type === 'human.attacked')
      if (bitten) break
      expect(on.animals).toEqual(off.animals)
      expect(on.animalRng).toEqual(off.animalRng)
      expect(on.rng).toEqual(off.rng)
      if (i % 500 === 0) expect(strip(on)).toBe(JSON.stringify(off))
      if (i % 250 === 0) {
        for (const percepts of perceptionSystem(on).values()) {
          expect((percepts.animals ?? []).some((animal) => animal.id.startsWith('wolf-'))).toBe(false)
        }
      }
    }
  })

  it('the same seed gives the same world after 3000 ticks', { timeout: 240_000 }, () => {
    const a = createWorld({ seed: 3, sim: newGameWolves(3) })
    const b = createWorld({ seed: 3, sim: newGameWolves(3) })
    run(a, 3000)
    run(b, 3000)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })

  it('a save at 1500 ticks, loaded and run 1500 more, equals an unbroken run', { timeout: 240_000 }, () => {
    const unbroken = createWorld({ seed: 6, sim: newGameWolves(6) })
    const saved = createWorld({ seed: 6, sim: newGameWolves(6) })
    run(unbroken, 3000)
    run(saved, 1500)
    const file = JSON.parse(JSON.stringify({ schema: SAVE_SCHEMA, world: packWorld(saved) }))
    const loaded = restoreWorld(file)!
    expect(loaded).not.toBeNull()
    run(loaded, 1500)
    expect(JSON.stringify(loaded)).toBe(JSON.stringify(unbroken))
  })
})
