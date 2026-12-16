import { describe, expect, it } from 'vitest'
import { manhattan } from '../../src/shared/utils/grid'
import { advanceHunt } from '../../src/simulation/world/hunting'
import { DEFAULT_CONFIG, validateConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent } from '../../src/simulation/engine/types'
import { listAnimals, listHumans } from '../../src/simulation/selectors'

/** One hungry, empty-handed human with a single deer two tiles away. */
function scene() {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 1
  sim.animals.enabled = true
  sim.animals.count = 1
  const world = createWorld({ seed: 1, sim })
  const human = listHumans(world)[0]!
  const deer = listAnimals(world)[0]!
  for (let dx = 0; dx <= 2; dx++) world.map.tiles[human.position.y * world.map.width + human.position.x + dx] = 'grass'
  deer.pos = { x: human.position.x + 2, y: human.position.y }
  human.needs.hunger = 30
  human.personality.courage = 1
  human.personality.curiosity = 0
  return { world, human, deer }
}

const run = (world: ReturnType<typeof scene>['world'], ticks: number) => {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events.filter((event) => event.type === 'human.hunted')
}

describe('hunting (T-031d)', () => {
  it('turns a deer in view into carried food', () => {
    const { world, human } = scene()
    expect(run(world, 20).map((e) => e.actors)[0]).toEqual([human.id])
    expect(human.memory.experiences.some((e) => e.type === 'hunted')).toBe(true)
  })

  it('is the way to food when hunger is critical and no bush is known', () => {
    const { world, human, deer } = scene()
    human.needs.hunger = 10
    human.personality.courage = 0
    for (const id of Object.keys(world.resources)) if (world.resources[id]!.kind === 'food') delete world.resources[id]
    tick(world)
    expect(human.activity).toMatchObject({ kind: 'hunt', targetId: deer.id, reason: 'priority' })
  })

  it('gives the meat, keeps the number of deer and moves this one out of sight', () => {
    const { world, human, deer } = scene()
    deer.pos = { x: human.position.x + 1, y: human.position.y }
    human.activity = { ...human.activity, kind: 'hunt', targetId: deer.id, path: [] }
    const events: SimEvent[] = []
    for (let i = 0; i < world.config.animals.huntTicks; i++) advanceHunt(world, human, events)
    expect(events).toHaveLength(1)
    expect(human.inventory.food).toBe(world.config.animals.meatPerDeer)
    expect(human.activity.kind).toBe('idle')
    expect(listAnimals(world)).toHaveLength(1)
    expect(manhattan(world.map, human.position, listAnimals(world)[0]!.pos)).toBeGreaterThan(world.config.visionRadius)
  })

  it('gets nothing from a deer that is no longer beside the hunter', () => {
    const { world, human, deer } = scene()
    human.activity = { ...human.activity, kind: 'hunt', targetId: deer.id, path: [] }
    const events: SimEvent[] = []
    advanceHunt(world, human, events)
    expect(events).toEqual([])
    expect(human.activity.kind).toBe('idle')
  })

  it('stops hunting to eat the carried food when hunger is critical', () => {
    const { world, human, deer } = scene()
    human.needs.hunger = 10
    human.inventory.food = 1
    human.activity = { ...human.activity, kind: 'hunt', targetId: deer.id, path: [], reason: 'priority' }
    tick(world)
    expect(human.activity.kind).toBe('eat')
  })

  it('does not count the ticks beside the deer against the chase limit', () => {
    const { world, human, deer } = scene()
    deer.pos = { x: human.position.x + 1, y: human.position.y }
    world.tick = 100
    const startedTick = world.tick - world.config.social.maxChaseTicks
    human.activity = { ...human.activity, kind: 'hunt', targetId: deer.id, path: [], startedTick, workTicks: 2 }
    expect(run(world, 1)).toHaveLength(1)
  })

  it('rejects a hunting config the simulation cannot run', () => {
    for (const key of ['huntTicks', 'meatPerDeer'] as const) {
      const config = structuredClone(DEFAULT_CONFIG)
      config.animals[key] = 0
      expect(() => validateConfig(config), key).toThrow(new RegExp(`animals.${key}`))
    }
  })

  it('is the same for the same seed', () => {
    const a = scene()
    const b = scene()
    run(a.world, 200)
    run(b.world, 200)
    expect(a.world).toEqual(b.world)
  })
})
