import { describe, expect, expectTypeOf, it } from 'vitest'
import { distance, stepsFrom, toIndex } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { isFrontier } from '../../src/simulation/ai/explore'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { move } from '../../src/simulation/human/movement'
import { perceive } from '../../src/simulation/perception/perceive'
import { getKnowledge, listHumans } from '../../src/simulation/selectors'

const SMALL_MAP: SimConfig = {
  ...DEFAULT_CONFIG,
  mapSize: 64,
  lake: { ...DEFAULT_CONFIG.lake, count: 1 },
  groves: { ...DEFAULT_CONFIG.groves, count: 4 },
}

const run = (world: WorldState, ticks: number) => {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events
}


/**
 * Whether a frontier inside the human's home range can be walked to over remembered tiles.
 * Once water is known, frontiers beyond the range are not explored (D-049).
 */
function canDiscover({ map, config }: WorldState, human: Human): boolean {
  const home = Object.values(human.memory.places).find((place) => place.kind === 'shelter')!.pos
  const range = config.ai.roamRadius + config.ai.homeRangePerCuriosity * human.personality.curiosity ** 2
  const steps = stepsFrom(map, human.position, (p) => human.memory.tiles[toIndex(map, p)] === 'grass')
  return steps.some((walked, i) => {
    const pos = { x: i % map.width, y: Math.floor(i / map.width) }
    return walked >= 0 && distance(map, pos, home) <= range && isFrontier(map, human.memory, pos)
  })
}

describe('perception', () => {
  it('sees only what is inside the vision radius', () => {
    const world = createWorld({ seed: 1 })
    const human = listHumans(world)[0]!
    const { x, y } = human.position
    const { width } = world.map
    const within = (i: number) => ((i % width) - x) ** 2 + (Math.floor(i / width) - y) ** 2 <= 36
    const percepts = perceive(world, human)
    expect(percepts.tiles.every((t) => within(t.index))).toBe(true)
    expect(percepts.tiles.length).toBeGreaterThan(100)
    for (const food of percepts.food) expect(within(toIndex(world.map, food.pos))).toBe(true)
  })

  it('gives decisions no access to the world', () => {
    expectTypeOf<DecisionInput>().not.toHaveProperty('world')
    expectTypeOf<DecisionInput>().not.toHaveProperty('map')
    expectTypeOf<DecisionInput>().not.toHaveProperty('resources')
  })
})

describe('movement', () => {
  it('covers half the distance at half speed', () => {
    const human = listHumans(createWorld({ seed: 1 }))[0]!
    const path = Array.from({ length: 10 }, (_, i) => ({ x: i + 1, y: 0 }))
    human.activity.path = [...path]
    human.status.speedMultiplier = 0.5
    for (let i = 0; i < 8; i++) move(human, 1)
    expect(human.position).toEqual(path[3])
  })
})

describe('exploration', () => {
  it('shows every human the shelter on the first tick', () => {
    for (let seed = 0; seed < 50; seed++) {
      const world = createWorld({ seed })
      run(world, 1)
      for (const human of listHumans(world)) {
        expect(getKnowledge(human).shelter, `seed ${seed}`).toBe(true)
      }
    }
  })

  it('walks only on remembered, walkable tiles', () => {
    for (let seed = 0; seed < 5; seed++) {
      const world = createWorld({ seed })
      for (let t = 0; t < 600; t++) {
        tick(world)
        for (const human of listHumans(world)) {
          expect(world.map.tiles[toIndex(world.map, human.position)]).toBe('grass')
          for (const step of human.activity.path) {
            expect(human.memory.tiles[toIndex(world.map, step)]).toBe('grass')
          }
        }
      }
    }
  })

  // A 256 x 256 map takes far longer to explore, so this runs on a 64 x 64 one.
  // One case per seed keeps each case well inside the default timeout.
  it.each(Array.from({ length: 10 }, (_, seed) => seed))(
    'explores until there is nothing left to discover in its home range (seed %i)',
    (seed) => {
      const world = createWorld({ seed, sim: SMALL_MAP })
      run(world, 6000)
      for (const human of listHumans(world)) {
        expect(getKnowledge(human).water, `seed ${seed} ${human.identity.archetype}`).toBe(true)
        expect(canDiscover(world, human), `seed ${seed} ${human.identity.archetype}`).toBe(false)
      }
    },
  )

  // One case per seed keeps each case well inside the default timeout.
  it.each(Array.from({ length: 50 }, (_, seed) => seed))(
    'lets every human find water within 480 ticks (seed %i)',
    (seed) => {
      const world = createWorld({ seed })
      const late = () => listHumans(world).filter((human) => !getKnowledge(human).water)
      for (let t = 0; t < 480 && late().length > 0; t++) tick(world)
      expect(late().map((human) => human.identity.archetype)).toEqual([])
    },
  )

  it('reports each discovery of water and shelter once per human', () => {
    const world = createWorld({ seed: 2 })
    const found = run(world, 1500).flatMap((e) =>
      e.type === 'human.discovered' && e.data.what !== 'food' ? [`${e.actors[0]} ${e.data.what}`] : [],
    )
    expect(new Set(found).size).toBe(found.length)
  })
})
