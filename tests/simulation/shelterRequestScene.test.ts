import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, POPULATION_CONFIG, SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { knowHuman } from '../../src/simulation/memory/memory'
import { listHumans, listStructures } from '../../src/simulation/selectors'

// SHELTER_ACCESS.md 9.8: a scripted scene, so the test does not depend on a seed producing a request.
// A stranger asks the builder, is refused, asks again after the cooldown, is granted and rests inside.

interface Scene {
  world: WorldState
  host: Human
  stranger: Human
  shelterId: string
}

function scene(): Scene {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 2
  sim.population = structuredClone(POPULATION_CONFIG)
  sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
  const world = createWorld({ seed: 5, sim })
  const shelter = listStructures(world)[0]!
  // The stranger has the lower id, so that it leads when both start a Socialize at once.
  const [stranger, host] = listHumans(world) as [Human, Human]
  shelter.builderId = host.id
  // Both stand beside the shelter on grass they know, the host in view of the stranger.
  const row = shelter.pos.y - 3
  host.position = { x: shelter.pos.x + 4, y: row }
  stranger.position = { x: shelter.pos.x + 1, y: row }
  for (const human of [host, stranger]) human.memory.tiles = [...world.map.tiles]
  host.needs = { hunger: 100, thirst: 100, energy: 100, social: 40 }
  host.personality.sociability = 0.9
  stranger.needs = { hunger: 100, thirst: 100, energy: 50, social: 100 }
  // It knows water and food, so exploring has no pull (it adds 0.3 for an unknown need).
  const water = world.map.tiles.indexOf('water')
  if (water >= 0) stranger.memory.tiles[water] = 'water'
  const bush = Object.values(world.resources).find((resource) => resource.kind === 'food')!
  stranger.memory.places[bush.id] = { kind: 'food', pos: { ...bush.pos }, lastSeenTick: 0, lastKnownAmount: bush.amount }
  stranger.memory.places[shelter.id] = { kind: 'shelter', pos: shelter.pos, size: shelter.size, lastSeenTick: 0 }
  return { world, host, stranger, shelterId: shelter.id }
}

function runUntil(world: WorldState, types: string[], max: number): SimEvent[] {
  const found: SimEvent[] = []
  for (let i = 0; i < max && found.length === 0; i++) {
    found.push(...tick(world).events.filter((event) => types.includes(event.type)))
  }
  return found
}

describe('a request for a shelter, end to end', () => {
  it('is refused by a host who barely knows the stranger, then granted after the cooldown', { timeout: 60_000 }, () => {
    const s = scene()
    const { world, host, stranger, shelterId } = s
    const refused = runUntil(world, ['human.shelter_refused', 'human.shelter_granted'], 400)
    expect(refused.map((event) => event.type)).toEqual(['human.shelter_refused'])
    expect(refused[0]!.actors).toEqual([host.id, stranger.id])
    expect(world.structures[shelterId]!.guestIds).toBeUndefined()
    const refusedTick = stranger.memory.places[shelterId]!.refusedTick
    expect(refusedTick).toBe(refused[0]!.tick)

    // The host changes its mind, but the stranger waits out the cooldown first.
    knowHuman(host.memory, stranger.id, world.tick, stranger.position).affinity = 100
    knowHuman(host.memory, stranger.id, world.tick, stranger.position).familiarity = 100
    const early = runUntil(world, ['human.shelter_granted', 'human.shelter_refused'], 200)
    expect(early).toEqual([])

    // While it waited it built a shelter of its own, as designed. Take it away to repeat the ask.
    for (const id of Object.keys(world.structures)) {
      if (id === shelterId) continue
      delete world.structures[id]
      delete stranger.memory.places[id]
    }
    // Back to the start: both beside the shelter, idle, the stranger tired and the cooldown over.
    world.tick = refusedTick! + SHELTER_ACCESS_CONFIG.refusalCooldownTicks
    const shelter = world.structures[shelterId]!
    host.position = { x: shelter.pos.x + 4, y: shelter.pos.y - 3 }
    stranger.position = { x: shelter.pos.x + 1, y: shelter.pos.y - 3 }
    for (const human of [host, stranger]) human.activity = idle(world.tick)
    host.needs = { hunger: 100, thirst: 100, energy: 100, social: 40 }
    stranger.needs = { hunger: 100, thirst: 100, energy: 50, social: 100 }
    const granted = runUntil(world, ['human.shelter_granted', 'human.shelter_refused'], 600)
    expect(granted.map((event) => event.type)).toEqual(['human.shelter_granted'])
    expect(world.structures[shelterId]!.guestIds).toEqual([stranger.id])

    // The guest is no longer barred and rests inside on its next rest.
    stranger.needs.energy = 40
    let sheltered = false
    for (let i = 0; i < 3000 && !sheltered; i++) {
      sheltered = tick(world).events.some((e) => e.type === 'human.rested' && e.actors[0] === stranger.id && e.data.sheltered)
    }
    expect(sheltered).toBe(true)
  })
})
