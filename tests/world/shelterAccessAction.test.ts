import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, POPULATION_CONFIG, SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { listHumans, listStructures } from '../../src/simulation/selectors'
import { createShelterAccess } from '../../src/simulation/world/shelterAccess'

// SHELTER_ACCESS.md R3: capacity still applies to those who may enter, and a barred human is
// turned away without the shelter being marked full.

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }

/** Five founders, a starting shelter and the feature on (or off). `builder` built the shelter. */
function scene(feature: boolean): { world: WorldState; humans: Human[]; shelterId: string } {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 5
  sim.population = structuredClone(POPULATION_CONFIG)
  if (feature) sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  const world = createWorld({ seed: 5, sim })
  const shelter = listStructures(world)[0]!
  const humans = listHumans(world)
  if (feature) shelter.builderId = humans[0]!.id
  humans.forEach((human, i) => {
    human.position = { x: shelter.pos.x + (i % 3), y: shelter.pos.y + Math.floor(i / 3) }
    human.needs = { ...FULL, energy: 50 }
    human.activity = { ...idle(0), kind: 'rest', target: { ...human.position }, targetId: shelter.id }
  })
  return { world, humans, shelterId: shelter.id }
}

describe('resting in an owned shelter (SHELTER_ACCESS.md R3)', () => {
  it('lets the builder in and turns founders with no kin to the builder away, without marking it full', () => {
    const { world, humans, shelterId } = scene(true)
    tick(world)
    expect(humans[0]!.activity).toMatchObject({ kind: 'rest', targetId: shelterId, workTicks: 1 })
    for (const stranger of humans.slice(1)) {
      expect(stranger.activity.kind).toBe('idle')
      expect(stranger.memory.places[shelterId]?.fullSeenTick).toBeUndefined()
    }
  })

  it('a barred human told to rest on the spot rests outside, at the outside rate', () => {
    const { world, humans, shelterId } = scene(true)
    const stranger = humans[1]!
    stranger.activity = { ...idle(world.tick), kind: 'rest', target: { ...stranger.position }, targetId: null }
    const before = stranger.needs.energy
    tick(world)
    expect(stranger.activity).toMatchObject({ kind: 'rest', targetId: null })
    const { restOutsidePerTick } = DEFAULT_CONFIG.actions
    expect(stranger.needs.energy).toBeCloseTo(before - DEFAULT_CONFIG.needs.drainPerTick.energy + restOutsidePerTick)
    expect(stranger.memory.places[shelterId]?.fullSeenTick).toBeUndefined()
  })

  it('with the feature off the same strangers get in, up to shelterCapacity, and the next is marked full', () => {
    const { world, humans, shelterId } = scene(false)
    tick(world)
    for (const human of humans.slice(0, DEFAULT_CONFIG.shelterCapacity)) {
      expect(human.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    }
    expect(humans[3]!.memory.places[shelterId]?.fullSeenTick).toBe(world.tick)
  })

  it('still applies capacity to kin: a kin turned away by a full shelter marks it full', () => {
    const { world, humans, shelterId } = scene(true)
    const records = world.population!.records
    // humans[1..4] are children of the builder: all kin, so only capacity can stop them.
    for (const child of humans.slice(1)) {
      records[child.id]!.motherId = humans[0]!.id
      child.life!.motherId = humans[0]!.id
    }
    tick(world)
    const inside = humans.filter((human) => human.activity.kind === 'rest' && human.activity.targetId === shelterId)
    expect(inside).toHaveLength(DEFAULT_CONFIG.shelterCapacity)
    const turned = humans.filter((human) => !inside.includes(human))
    expect(turned).toHaveLength(2)
    for (const human of turned) expect(human.memory.places[shelterId]?.fullSeenTick).toBe(world.tick)
  })

  it('a kin inside keeps resting when the builder dies, and the shelter opens once no kin is left', () => {
    const { world, humans, shelterId } = scene(true)
    const [builder, kin, other] = humans
    world.population!.records[kin!.id]!.fatherId = builder!.id
    kin!.life!.fatherId = builder!.id
    tick(world)
    expect(kin!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    delete world.humans[builder!.id]
    world.population!.records[builder!.id]!.diedTick = world.tick
    world.population!.records[builder!.id]!.cause = 'removed'
    tick(world)
    expect(kin!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    expect(other!.memory.places[shelterId]?.fullSeenTick).toBeUndefined()
    delete world.humans[kin!.id]
    other!.activity = { ...idle(world.tick), kind: 'rest', target: { ...other!.position }, targetId: shelterId }
    tick(world)
    expect(other!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
  })
})

describe('guests and the door (SHELTER_ACCESS.md 9.3, 9.11 item 3)', () => {
  it('a guest enters on its next rest, and a barred stranger is still kept out', () => {
    const { world, humans, shelterId } = scene(true)
    world.structures[shelterId]!.guestIds = [humans[1]!.id]
    tick(world)
    expect(humans[1]!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    expect(humans[2]!.activity.kind).toBe('idle')
  })

  it('a guest is turned away by a full shelter, which is marked full and reported', () => {
    const { world, humans, shelterId } = scene(true)
    const records = world.population!.records
    for (const child of humans.slice(1, 4)) {
      records[child.id]!.motherId = humans[0]!.id
      child.life!.motherId = humans[0]!.id
    }
    world.structures[shelterId]!.guestIds = [humans[4]!.id]
    const { events } = tick(world)
    expect(humans[4]!.activity.kind).toBe('idle')
    expect(humans[4]!.memory.places[shelterId]?.fullSeenTick).toBe(world.tick)
    const turned = events.filter((event) => event.type === 'human.shelter_turned_away')
    expect(turned.map((event) => event.actors[0])).toContain(humans[4]!.id)
    expect(turned.every((event) => event.type === 'human.shelter_turned_away' && event.data.shelterId === shelterId)).toBe(true)
  })

  it('reports no turned-away event for a barred human or with the feature off', () => {
    const on = scene(true)
    expect(tick(on.world).events.some((event) => event.type === 'human.shelter_turned_away')).toBe(false)
    const off = scene(false)
    expect(tick(off.world).events.some((event) => event.type === 'human.shelter_turned_away')).toBe(false)
  })
})

describe('kin beds (D-085, kinReservedPlaces 1 of 3)', () => {
  it('lets one stranger in beside the builder, turns the next away at the door and marks the shelter full', () => {
    const { world, humans, shelterId } = scene(true)
    world.config.shelterAccess!.kinReservedPlaces = 1
    tick(world)
    expect(humans[0]!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    expect(humans[1]!.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    for (const turnedAway of humans.slice(2)) {
      expect(turnedAway.activity.kind).toBe('idle')
      expect(turnedAway.memory.places[shelterId]?.fullSeenTick).toBe(world.tick)
    }
  })

  it('keeps the last bed for a kin who arrives after two strangers', () => {
    const { world, humans, shelterId } = scene(true)
    world.config.shelterAccess!.kinReservedPlaces = 1
    const records = world.population!.records
    const kin = humans[4]!
    records[kin.id]!.motherId = humans[0]!.id
    kin.life!.motherId = humans[0]!.id
    tick(world)
    expect(kin.activity).toMatchObject({ kind: 'rest', targetId: shelterId })
    expect(humans[2]!.activity.kind).toBe('idle')
  })

  it('bars nobody outright, so no human is told a shelter is closed to it', () => {
    const { world, humans } = scene(true)
    world.config.shelterAccess!.kinReservedPlaces = 1
    const access = createShelterAccess(world)!
    for (const human of humans) expect(access.mayRest(human.id, listStructures(world)[0]!)).toBe(true)
  })
})
