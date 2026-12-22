import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore } from '../../src/app/store'
import { POPULATION_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { validateCommand } from '../../src/simulation/engine/commands'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { lifeSystem, removeHuman } from '../../src/simulation/human/life'
import { listHumans } from '../../src/simulation/selectors'
import { summarizeWorld } from '../../src/simulation/worldStatus'

const FAST = {
  ...POPULATION_CONFIG,
  adultAgeTicks: 100,
  lifespanTicks: 400,
  lifespanSpreadTicks: 50,
  founderExtraAgeTicks: 100,
  birthCooldownTicks: 50,
}

function newGame(seed = 1, humanCount = 4, population = FAST): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount }))
  sim.population = { ...population, hp: { ...population.hp } }
  // Not about wolves (T-043 C4).
  delete sim.wolves
  return createWorld({ seed, sim })
}

function life(world: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  lifeSystem(world, events)
  return events
}

describe('death (T-043 C3a)', () => {
  it('kills a human who reaches the end of the lifespan', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    world.tick = human.life!.bornTick + human.life!.lifespan
    const events = life(world)
    expect(world.humans[human.id]).toBeUndefined()
    const died = events.find((e) => e.type === 'human.died')!
    expect(died.actors).toEqual([human.id])
    expect(died.data).toMatchObject({ cause: 'old_age' })
    const record = world.population!.records[human.id]!
    expect(record.diedTick).toBe(world.tick)
    expect(record.cause).toBe('old_age')
  })

  it('spares a human one tick before the end', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    world.tick = human.life!.bornTick + human.life!.lifespan - 1
    life(world)
    expect(world.humans[human.id]).toBeDefined()
  })

  it('drains HP at zero hunger and kills by hunger', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    human.needs.hunger = 0
    human.life!.hp = 100
    const { hungerDrain } = world.config.population!.hp
    life(world)
    expect(human.life!.hp).toBeCloseTo(100 - hungerDrain, 10)
    human.life!.hp = 0.001
    const events = life(world)
    expect(events.find((e) => e.type === 'human.died')!.data).toMatchObject({ cause: 'hunger' })
  })

  it('names thirst as the cause when hunger and thirst are both zero', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    human.needs.hunger = 0
    human.needs.thirst = 0
    human.life!.hp = 0.001
    const events = life(world)
    expect(events.find((e) => e.type === 'human.died')!.data).toMatchObject({ cause: 'thirst' })
  })

  it('restores HP up to the maximum when neither need is zero', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    human.life!.hp = 50
    life(world)
    expect(human.life!.hp).toBeCloseTo(50 + world.config.population!.hp.regen, 10)
    human.life!.hp = 99.99999
    life(world)
    expect(human.life!.hp).toBe(world.config.population!.hp.max)
  })

  it('ends a conversation of the dead as interrupted and frees the partner', () => {
    const world = newGame()
    const [a, b] = listHumans(world)
    a!.activity = { ...a!.activity, kind: 'converse', targetId: b!.id, seeking: true }
    b!.activity = { ...b!.activity, kind: 'converse', targetId: a!.id, seeking: false }
    const events: SimEvent[] = []
    removeHuman(world, a!.id, 'removed', events)
    const conversed = events.find((e) => e.type === 'human.conversed')
    expect(conversed?.data).toMatchObject({ completed: false })
    expect(b!.activity.kind).not.toBe('converse')
  })

  it('reports extinction once, when the last human dies', () => {
    const world = newGame(1, 3)
    const events: SimEvent[] = []
    for (const human of listHumans(world)) human.life!.hp = 0
    for (const human of listHumans(world)) human.needs.hunger = 0
    lifeSystem(world, events)
    expect(Object.keys(world.humans)).toHaveLength(0)
    expect(events.filter((e) => e.type === 'world.extinct')).toHaveLength(1)
    expect(events.filter((e) => e.type === 'human.died')).toHaveLength(3)
  })

  it('does not report extinction while someone lives', () => {
    const world = newGame()
    const events: SimEvent[] = []
    removeHuman(world, listHumans(world)[0]!.id, 'removed', events)
    expect(events.some((e) => e.type === 'world.extinct')).toBe(false)
  })

  it('ignores an id that is not alive', () => {
    const world = newGame()
    const events: SimEvent[] = []
    removeHuman(world, 'human-999', 'removed', events)
    expect(events).toEqual([])
  })

  it('rejects a Creator command that names the dead', () => {
    const world = newGame()
    const id = listHumans(world)[0]!.id
    removeHuman(world, id, 'removed', [])
    const problem = validateCommand(world, { type: 'set_need', humanId: id, need: 'hunger', value: 50 })
    expect(problem).toBe('unknown_human')
  })

  it('does nothing without a population', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 1, humanCount: 3 }))
    delete sim.wolves
    delete sim.shelterAccess
    delete sim.population
    const world = createWorld({ seed: 1, sim })
    expect(life(world)).toEqual([])
    expect(Object.keys(world.humans)).toHaveLength(3)
  })

  it('is deterministic', () => {
    const run = () => {
      const world = newGame(5)
      const events: SimEvent[] = []
      for (let i = 0; i < 600; i++) events.push(...tick(world).events)
      return { events, humans: Object.keys(world.humans), records: world.population!.records }
    }
    expect(run()).toEqual(run())
  })

  it('survives a world that nobody lives in', () => {
    const world = newGame(1, 2)
    for (const human of listHumans(world)) removeHuman(world, human.id, 'removed', [])
    for (let i = 0; i < 100; i++) tick(world)
    const store = new SimulationStore(world)
    const snapshot = store.getSnapshot()
    expect(snapshot.humans).toEqual([])
    expect(snapshot.worldStatus.extinct).toBe(true)
    expect(snapshot.paused).toBe(true)
  })

  it('stops the clock in the middle of a batch when the world goes extinct', () => {
    const world = newGame(1, 2)
    for (const human of listHumans(world)) {
      human.needs.hunger = 0
      human.life!.hp = 0.5
    }
    const store = new SimulationStore(world)
    const ran = store.runTicks(500)
    expect(ran).toBeLessThan(500)
    expect(store.getSnapshot().paused).toBe(true)
    expect(store.getSnapshot().events.some((e) => e.type === 'world.extinct')).toBe(true)
  })

  it('keeps the names of the dead in the snapshot', () => {
    const world = newGame()
    const human = listHumans(world)[0]!
    const name = human.identity.name
    removeHuman(world, human.id, 'removed', [])
    const snapshot = new SimulationStore(world).getSnapshot()
    expect(snapshot.names[human.id]).toBe(name)
    expect(snapshot.records[human.id]!.cause).toBe('removed')
  })

  it('summarizes deaths by cause and the highest generation', () => {
    const world = newGame()
    const [a, b] = listHumans(world)
    removeHuman(world, a!.id, 'hunger', [])
    removeHuman(world, b!.id, 'hunger', [])
    const summary = summarizeWorld(world)
    expect(summary.deaths).toEqual({ hunger: 2 })
    expect(summary.everLived).toBe(4)
    expect(summary.highestGeneration).toBe(1)
    expect(summary.extinct).toBe(false)
  })

  it('turns follow off when the selected human dies, and keeps the selection', () => {
    const world = newGame(1, 3)
    const human = listHumans(world)[0]!
    human.needs.hunger = 0
    human.life!.hp = 0.1
    const store = new SimulationStore(world)
    store.selectHuman(human.id)
    store.setFollowing(true)
    store.runTicks(30)
    const snapshot = store.getSnapshot()
    expect(world.humans[human.id]).toBeUndefined()
    expect(snapshot.following).toBe(false)
    expect(snapshot.selectedHumanId).toBe(human.id)
  })

  it('does not switch follow on for a human who is gone', () => {
    const world = newGame(1, 3)
    const human = listHumans(world)[0]!
    const store = new SimulationStore(world)
    store.selectHuman(human.id)
    removeHuman(world, human.id, 'removed', [])
    store.setFollowing(true)
    expect(store.getSnapshot().following).toBe(false)
  })

  it('keeps an extinct world stopped when play is pressed', () => {
    const world = newGame(1, 2)
    for (const human of listHumans(world)) removeHuman(world, human.id, 'removed', [])
    const store = new SimulationStore(world)
    store.setPaused(false)
    expect(store.getSnapshot().paused).toBe(true)
  })

  it('reports the maximum HP of the config', () => {
    const world = newGame()
    world.config.population!.hp.max = 200
    expect(new SimulationStore(world).getSnapshot().hpMax).toBe(200)
  })
})
