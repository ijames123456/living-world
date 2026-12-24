import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld } from '../../src/app/restoreWorld'
import { saveFile } from '../../src/app/saveSchema'
import { DEFAULT_CONFIG, REST_CONFIG, validateConfig, WOLF_CONFIG, type RestConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { animalSystem } from '../../src/simulation/engine/systems/animals'
import { isWolfAsleep, wolfSystem } from '../../src/simulation/engine/systems/wolves'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listAnimals, listHumans, listWolves } from '../../src/simulation/selectors'
import { isResting } from '../../src/simulation/world/rest'

// D-113: animals lie down on a fixed cycle.

/** Always resting: every tick is in the resting part. */
const ALWAYS: RestConfig = { periodTicks: 10, restTicks: 10 }

/** A New Game world. */
function world(seed = 1): WorldState {
  return createWorld({ seed, sim: toSimConfig(normalizeOptions({ seed })) })
}

const positions = (list: readonly { pos: unknown }[]) => JSON.stringify(list.map((each) => each.pos))

describe('isResting', () => {
  it('is never true without a cycle', () => {
    expect(isResting({ seed: 1, tick: 0 }, 'deer-1', undefined)).toBe(false)
  })

  it('rests restTicks of every periodTicks', () => {
    const rest = { periodTicks: 240, restTicks: 60 }
    const ticks = Array.from({ length: 480 }, (_, tick) => isResting({ seed: 1, tick }, 'deer-1', rest))
    expect(ticks.filter(Boolean)).toHaveLength(120)
    expect(ticks.slice(0, 240)).toEqual(ticks.slice(240))
  })

  it('shifts the cycle from one animal to another', () => {
    const at = (id: string) => Array.from({ length: 240 }, (_, tick) => isResting({ seed: 1, tick }, id, REST_CONFIG))
    expect(at('deer-1')).not.toEqual(at('deer-2'))
  })
})

describe('rest config', () => {
  it('is set by New Game and not by the default config', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 1 }))
    expect(sim.animals.rest).toEqual(REST_CONFIG)
    expect(sim.wolves?.rest).toEqual(REST_CONFIG)
    expect(DEFAULT_CONFIG.animals.rest).toBeUndefined()
  })

  it.each([
    { periodTicks: 0, restTicks: 1 },
    { periodTicks: 10, restTicks: 0 },
    { periodTicks: 10, restTicks: 11 },
    { periodTicks: 10.5, restTicks: 1 },
  ])('rejects %o', (bad) => {
    for (const key of ['animals', 'wolves'] as const) {
      const sim = toSimConfig(normalizeOptions({ seed: 1 }))
      sim[key]!.rest = bad
      expect(() => validateConfig(sim)).toThrow(new RegExp(`${key}.rest`))
    }
  })
})

describe('resting deer', () => {
  it('do not move and draw nothing', () => {
    const made = world()
    made.config.animals.rest = ALWAYS
    const before = positions(listAnimals(made))
    const rng = JSON.stringify(made.animalRng)
    made.tick = made.config.animals.moveEveryTicks
    animalSystem(made)
    expect(positions(listAnimals(made))).toBe(before)
    expect(JSON.stringify(made.animalRng)).toBe(rng)
  })
})

/** A world with no humans, so no wolf has prey. */
function emptyWorld(): WorldState {
  const made = world()
  made.humans = {}
  made.config.wolves!.rest = ALWAYS
  made.tick = made.config.wolves!.moveEveryTicks
  return made
}

describe('resting wolves', () => {
  it('do not wander and are asleep', () => {
    const made = emptyWorld()
    const before = positions(listWolves(made))
    const events: SimEvent[] = []
    const rng = JSON.stringify(made.wolfRng)
    wolfSystem(made, events)
    expect(positions(listWolves(made))).toBe(before)
    expect(JSON.stringify(made.wolfRng)).toBe(rng)
    expect(listWolves(made).every((wolf) => isWolfAsleep(made, wolf))).toBe(true)
  })

  it('wake and bite when hungry beside a human resting outdoors', () => {
    const made = world()
    made.config.wolves!.rest = ALWAYS
    const human = listHumans(made)[0]!
    const wolf = listWolves(made)[0]!
    wolf.pos = { x: human.position.x + 1, y: human.position.y }
    human.activity = { kind: 'rest', targetId: null, startedTick: 0, workTicks: 3 } as Human['activity']
    made.tick = made.config.wolves!.moveEveryTicks
    expect(isWolfAsleep(made, wolf)).toBe(false)
    const events: SimEvent[] = []
    wolfSystem(made, events)
    expect(events.some((event) => event.type === 'human.attacked')).toBe(true)
    expect(isWolfAsleep(made, wolf)).toBe(true)
  })

  it('are never asleep without a cycle', () => {
    const made = emptyWorld()
    delete made.config.wolves!.rest
    expect(listWolves(made).some((wolf) => isWolfAsleep(made, wolf))).toBe(false)
  })

  it('are not asleep outside the resting part of the cycle', () => {
    const made = emptyWorld()
    made.config.wolves!.rest = REST_CONFIG
    const wolf = listWolves(made)[0]!
    made.tick = 0
    while (isResting(made, wolf.id, REST_CONFIG)) made.tick += 1
    expect(isWolfAsleep(made, wolf)).toBe(false)
  })
})

/**
 * One always-resting wolf and one human resting outdoors `away` tiles to its east, all on grass.
 * `edit` changes the two before the move.
 */
function hunt(away: number, edit?: (made: WorldState) => void) {
  const made = world()
  made.config.wolves!.rest = ALWAYS
  made.map.tiles.fill('grass')
  made.structures = {}
  made.animals = {}
  const [human, ...others] = listHumans(made)
  for (const other of others) delete made.humans[other.id]
  human!.position = { x: 100 + away, y: 100 }
  human!.activity = { kind: 'rest', targetId: null, startedTick: 0, workTicks: 3 } as Human['activity']
  const wolf = { id: 'wolf-1', pos: { x: 100, y: 100 }, satedUntil: 0 }
  made.wolves = { [wolf.id]: wolf }
  made.tick = made.config.wolves!.moveEveryTicks * 10
  edit?.(made)
  const asleep = isWolfAsleep(made, wolf)
  wolfSystem(made, [])
  return { asleep, x: wolf.pos.x }
}

describe('hunting while the cycle says rest', () => {
  const { senseRadius } = WOLF_CONFIG

  it.each([2, senseRadius])('steps towards prey %i tiles away', (away) => {
    expect(hunt(away)).toEqual({ asleep: false, x: 101 })
  })

  it('sleeps on when the prey is out of reach', () => {
    expect(hunt(senseRadius + 1)).toEqual({ asleep: true, x: 100 })
  })

  it('sleeps on when the prey was bitten lately', () => {
    const bitten = (made: WorldState) => {
      listHumans(made)[0]!.life!.lastAttackedTick = made.tick
    }
    expect(hunt(2, bitten)).toEqual({ asleep: true, x: 100 })
  })

  it('sleeps on beside prey when sated', () => {
    const sated = (made: WorldState) => {
      made.wolves!['wolf-1']!.satedUntil = made.tick + 1
    }
    expect(hunt(1, sated)).toEqual({ asleep: true, x: 100 })
  })
})

describe('determinism (D-113)', () => {
  it('gives the same world twice for the same seed', () => {
    const a = world(3)
    const b = world(3)
    for (let i = 0; i < 600; i++) {
      tick(a)
      tick(b)
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe('isWolfAsleep and wolfSystem agree', () => {
  it('a wolf asleep before its move neither moves nor bites', { timeout: 120_000 }, () => {
    const made = world(2)
    let asleepMoves = 0
    for (let i = 0; i < 3000; i++) {
      tick(made)
      made.tick += 1
      if (made.tick % made.config.wolves!.moveEveryTicks === 0) {
        const asleep = listWolves(made).filter((wolf) => isWolfAsleep(made, wolf))
        const before = positions(asleep)
        const events: SimEvent[] = []
        wolfSystem(made, events)
        expect(positions(asleep)).toBe(before)
        const biters = events.map((event) => (event.type === 'human.attacked' ? event.data.wolfId : null))
        expect(asleep.filter((wolf) => biters.includes(wolf.id))).toEqual([])
        asleepMoves += asleep.length
      }
      made.tick -= 1
    }
    expect(asleepMoves).toBeGreaterThan(0)
  })
})

describe('saved games (D-113)', () => {
  it('keeps the rest blocks of a save', () => {
    const loaded = restoreWorld(JSON.parse(JSON.stringify(saveFile(world()))))!
    expect(loaded.config.animals.rest).toEqual(REST_CONFIG)
    expect(loaded.config.wolves!.rest).toEqual(REST_CONFIG)
  })

  it('adds no rest block to a schema 23 save', () => {
    const made = world()
    delete made.config.animals.rest
    delete made.config.wolves!.rest
    const loaded = restoreWorld(JSON.parse(JSON.stringify({ ...saveFile(made), schema: 23 })))!
    expect(loaded.config.animals.rest).toBeUndefined()
    expect(loaded.config.wolves!.rest).toBeUndefined()
  })

  it.each([null, { periodTicks: 10, restTicks: 11 }])('drops a save with rest %o', (bad) => {
    const made = world()
    made.config.animals.rest = bad as RestConfig
    expect(restoreWorld(JSON.parse(JSON.stringify(saveFile(made))))).toBeNull()
  })
})
