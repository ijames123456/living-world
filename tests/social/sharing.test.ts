import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { perceive } from '../../src/simulation/perception/perceive'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'
import { advanceShare } from '../../src/simulation/social/sharing'

/** Two humans side by side: the first carries food, the second is hungry. */
function pair(enabled = true) {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 2
  sim.social.sharing.enabled = enabled
  const world = createWorld({ seed: 1, sim })
  const [giver, receiver] = listHumans(world)
  receiver!.position = { x: giver!.position.x + 1, y: giver!.position.y }
  giver!.inventory.food = 3
  receiver!.needs.hunger = 30
  return { world, giver: giver!, receiver: receiver! }
}

const sharesIn = (world: WorldState, ticks: number) => {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) events.push(...tick(world).events)
  return events.filter((event) => event.type === 'human.shared_food')
}

const offer = (world: WorldState, giver: ReturnType<typeof pair>['giver'], targetId: string) => {
  giver.activity = { ...giver.activity, kind: 'share_food', targetId, path: [] }
  const events: SimEvent[] = []
  advanceShare(world, giver, events)
  return events
}

describe('sharing food (D-069)', () => {
  it('gives one food to a hungry human in view', () => {
    const { world, giver, receiver } = pair()
    expect(sharesIn(world, 3).map((e) => e.actors)).toEqual([[giver.id, receiver.id]])
  })

  it('does nothing while sharing is off', () => {
    expect(sharesIn(pair(false).world, 3)).toEqual([])
  })

  it('moves the food and raises the relationship on both sides, the receiver more', () => {
    const { world, giver, receiver } = pair()
    expect(offer(world, giver, receiver.id)).toHaveLength(1)
    expect([giver.inventory.food, receiver.inventory.food]).toEqual([2, 1])
    expect(giver.memory.humans[receiver.id]).toMatchObject({ affinity: 3, familiarity: 5 })
    expect(receiver.memory.humans[giver.id]).toMatchObject({ affinity: 8, familiarity: 5 })
    expect(giver.memory.experiences.at(-1)).toMatchObject({ type: 'gave_food', withId: receiver.id })
    expect(receiver.memory.experiences.at(-1)).toMatchObject({ type: 'received_food', withId: giver.id })
  })

  it.each(['gather', 'hunt'] as const)('stops a receiver that was off to %s', (kind) => {
    const { world, giver, receiver } = pair()
    receiver.activity = { ...receiver.activity, kind }
    offer(world, giver, receiver.id)
    expect(receiver.activity.kind).toBe('idle')
  })

  it('gives nothing to a human that already carries food', () => {
    const { world, giver, receiver } = pair()
    receiver.inventory.food = 1
    expect(offer(world, giver, receiver.id)).toEqual([])
    expect(giver.inventory.food).toBe(3)
  })

  it('does not walk after a hungry human that already carries food', () => {
    const { world, giver, receiver } = pair()
    receiver.inventory.food = 1
    expect(perceive(world, giver).humans[0]?.hungry).toBeUndefined()
  })

  it('keeps the last food', () => {
    const { world, giver, receiver } = pair()
    giver.inventory.food = 1
    expect(offer(world, giver, receiver.id)).toEqual([])
  })

  it('does not share again with the same human during the cooldown', () => {
    const { world, giver, receiver } = pair()
    offer(world, giver, receiver.id)
    receiver.inventory.food = 0
    receiver.needs.hunger = 30
    giver.activity = { ...giver.activity, kind: 'idle', targetId: null }
    expect(sharesIn(world, 3)).toEqual([])
  })
})
