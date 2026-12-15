import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { perceive } from '../../src/simulation/perception/perceive'
import { listHumans } from '../../src/simulation/selectors'

/** Ticks until some human sees another this tick. */
function untilSighting(world: WorldState): [Human, Human] {
  for (let i = 0; i < 2000; i++) {
    tick(world)
    for (const human of listHumans(world)) {
      for (const [id, known] of Object.entries(human.memory.humans)) {
        if (known.lastSeenTick === world.tick) return [human, world.humans[id]!]
      }
    }
  }
  throw new Error('Nobody met anyone')
}

describe('relationship memory', () => {
  it('starts every newly met human neutral and unfamiliar, and reports the meeting', () => {
    let meetings = 0
    for (let seed = 1; seed <= 5; seed++) {
      const world = createWorld({ seed })
      const known = new Map(listHumans(world).map((h) => [h.id, new Set<string>()]))
      for (let i = 0; i < 1000; i++) {
        const { events } = tick(world)
        for (const human of listHumans(world)) {
          const before = known.get(human.id)!
          for (const [id, memory] of Object.entries(human.memory.humans)) {
            if (before.has(id)) continue
            before.add(id)
            meetings++
            // Seen this tick, before anyone could talk to anyone.
            expect(memory).toMatchObject({
              lastSeenTick: world.tick,
              affinity: 0,
              familiarity: 0,
              lastInteractionTick: null,
            })
            expect(events).toContainEqual(
              expect.objectContaining({ type: 'human.met', actors: [human.id, id] }),
            )
          }
        }
      }
    }
    expect(meetings).toBeGreaterThan(0)
  })

  it('keeps relationship fields when the human is seen again', () => {
    // Nobody seeks company, so that no conversation changes the fields.
    const social = { ...DEFAULT_CONFIG.social, seekBelow: 0 }
    const world = createWorld({ seed: 1, sim: { ...DEFAULT_CONFIG, social } })
    let checked = false
    for (let attempt = 0; attempt < 50 && !checked; attempt++) {
      const [self, other] = untilSighting(world)
      self.memory.humans[other.id]!.affinity = 7
      tick(world)
      const known = self.memory.humans[other.id]!
      expect(known.affinity).toBe(7)
      checked = known.lastSeenTick === world.tick
      known.affinity = 0
    }
    expect(checked).toBe(true)
  })

  it("perceives the other human's activity", () => {
    const world = createWorld({ seed: 1 })
    const [self, other] = listHumans(world)
    // Put the other human right next to this one, so it is in view.
    other!.position = { ...self!.position }
    other!.activity.kind = 'rest'
    other!.activity.targetId = 'shelter-test'
    const seen = perceive(world, self!).humans.find((h) => h.id === other!.id)
    expect(seen).toMatchObject({ activity: 'rest', targetId: 'shelter-test' })
  })
})
