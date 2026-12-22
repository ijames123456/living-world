import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, POPULATION_CONFIG, SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { knowHuman } from '../../src/simulation/memory/memory'
import { listHumans, listStructures } from '../../src/simulation/selectors'
import { interruptConversation } from '../../src/simulation/social/conversation'
import { compareIds } from '../../src/simulation/social/pairs'
import { answerShelterRequest } from '../../src/simulation/social/shelterRequest'

// SHELTER_ACCESS.md 9.3: the host answers when the requester's conversation completes.

interface Scene {
  world: WorldState
  host: Human
  requester: Human
  shelterId: string
}

/** `host` built the shelter; `requester` is a stranger who asks `host` about it. */
function scene(): Scene {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 3
  sim.population = structuredClone(POPULATION_CONFIG)
  sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  const world = createWorld({ seed: 5, sim })
  const shelter = listStructures(world)[0]!
  const [host, requester] = listHumans(world) as [Human, Human]
  shelter.builderId = host.id
  requester.activity = { ...idle(0), kind: 'converse', targetId: host.id, seeking: true, askShelterId: shelter.id }
  host.activity = { ...idle(0), kind: 'converse', targetId: requester.id, seeking: false }
  requester.memory.places[shelter.id] = { kind: 'shelter', pos: shelter.pos, size: shelter.size, lastSeenTick: 0 }
  return { world, host, requester, shelterId: shelter.id }
}

function hostKnows({ world, host, requester }: Scene, affinity: number, familiarity: number): void {
  const known = knowHuman(host.memory, requester.id, world.tick, requester.position)
  known.affinity = affinity
  known.familiarity = familiarity
}

function answer(s: Scene): SimEvent[] {
  const events: SimEvent[] = []
  answerShelterRequest(s.world, s.requester, s.host, events)
  return events
}

describe('answerShelterRequest', () => {
  it('grants at both thresholds: guest written, both remember, one event', () => {
    const s = scene()
    const { grantMinAffinity, grantMinFamiliarity } = SHELTER_ACCESS_CONFIG
    hostKnows(s, grantMinAffinity, grantMinFamiliarity)
    s.requester.memory.places[s.shelterId]!.refusedTick = 3
    const events = answer(s)
    expect(events).toEqual([{ tick: s.world.tick, type: 'human.shelter_granted', actors: [s.host.id, s.requester.id], data: { shelterId: s.shelterId } }])
    expect(s.world.structures[s.shelterId]!.guestIds).toEqual([s.requester.id])
    expect(s.requester.memory.places[s.shelterId]!.refusedTick).toBeUndefined()
    expect(s.host.memory.experiences.at(-1)).toMatchObject({ type: 'granted_shelter', withId: s.requester.id, placeId: s.shelterId })
    expect(s.requester.memory.experiences.at(-1)).toMatchObject({ type: 'was_granted_shelter', withId: s.host.id, placeId: s.shelterId })
  })

  it('refuses just below either threshold and writes the cooldown tick', () => {
    const { grantMinAffinity, grantMinFamiliarity } = SHELTER_ACCESS_CONFIG
    for (const [affinity, familiarity] of [
      [grantMinAffinity - 0.5, grantMinFamiliarity],
      [grantMinAffinity, grantMinFamiliarity - 0.5],
    ] as const) {
      const s = scene()
      s.world.tick = 77
      hostKnows(s, affinity, familiarity)
      const events = answer(s)
      expect(events.map((e) => e.type)).toEqual(['human.shelter_refused'])
      expect(s.world.structures[s.shelterId]!.guestIds).toBeUndefined()
      expect(s.requester.memory.places[s.shelterId]!.refusedTick).toBe(77)
      expect(s.host.memory.experiences.at(-1)).toMatchObject({ type: 'refused_shelter' })
      expect(s.requester.memory.experiences.at(-1)).toMatchObject({ type: 'was_refused_shelter' })
    }
  })

  it('keeps guestIds sorted, without duplicates, and drops guests who died', () => {
    const s = scene()
    const [, , third] = listHumans(s.world) as [Human, Human, Human]
    s.world.structures[s.shelterId]!.guestIds = ['human-999', third.id]
    hostKnows(s, 100, 100)
    answer(s)
    const expected = [third.id, s.requester.id].sort(compareIds)
    expect(s.world.structures[s.shelterId]!.guestIds).toEqual(expected)
  })

  it('does nothing when the request came from no shelter, or the feature is off', () => {
    const s = scene()
    hostKnows(s, 100, 100)
    delete s.requester.activity.askShelterId
    expect(answer(s)).toEqual([])
    const off = scene()
    hostKnows(off, 100, 100)
    delete off.world.config.shelterAccess
    expect(answer(off)).toEqual([])
    expect(off.world.structures[off.shelterId]!.guestIds).toBeUndefined()
  })

  it('does nothing when the host may not grant, or the requester may already rest there', () => {
    const stranger = scene()
    hostKnows(stranger, 100, 100)
    stranger.world.structures[stranger.shelterId]!.builderId = listHumans(stranger.world)[2]!.id
    expect(answer(stranger)).toEqual([])

    const kin = scene()
    hostKnows(kin, 100, 100)
    kin.world.structures[kin.shelterId]!.guestIds = [kin.requester.id]
    expect(answer(kin)).toEqual([])
    expect(kin.requester.memory.experiences.some((e) => e.type === 'was_granted_shelter')).toBe(false)
  })

  it('does nothing when the shelter is gone', () => {
    const s = scene()
    hostKnows(s, 100, 100)
    delete s.world.structures[s.shelterId]
    expect(answer(s)).toEqual([])
  })

  it('an interrupted conversation gets no answer', () => {
    const s = scene()
    hostKnows(s, 100, 100)
    const events: SimEvent[] = []
    interruptConversation(s.world, s.requester, events)
    expect(events.map((e) => e.type)).toEqual(['human.conversed'])
    expect(s.world.structures[s.shelterId]!.guestIds).toBeUndefined()
  })
})
