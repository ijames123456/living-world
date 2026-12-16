import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { perceive } from '../../src/simulation/perception/perceive'
import { listHumans, listStructures } from '../../src/simulation/selectors'
import { advanceConversation, advanceSocialize } from '../../src/simulation/social/conversation'
import { advanceShare } from '../../src/simulation/social/sharing'
import { entryOf, isInside } from '../../src/simulation/world/shelters'

const SOCIAL = ['human.invited', 'human.declined', 'human.conversation_started', 'human.conversed']

/**
 * Two humans, food sharing on: `inside` rests in the starting shelter (past its first rest tick)
 * and `outside` stands beside it. With solid shelters `inside` is on the entry tile, otherwise on
 * a shelter tile, as each mode puts a sheltered human.
 */
function scene(solid: boolean): { world: WorldState; inside: Human; outside: Human } {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 2
  sim.social.sharing.enabled = true
  if (solid) sim.solidShelters = true
  const world = createWorld({ seed: 1, sim })
  const shelter = listStructures(world)[0]!
  const [inside, outside] = listHumans(world)
  const at = solid ? entryOf(world.map, shelter)! : { ...shelter.pos }
  inside!.position = { ...at }
  inside!.needs = { hunger: 30, thirst: 90, energy: 40, social: 30 }
  inside!.inventory.food = 0
  inside!.activity = { ...idle(world.tick), kind: 'rest', target: { ...at }, targetId: shelter.id, workTicks: 1 }
  outside!.position = { x: at.x - 1, y: at.y }
  outside!.needs = { hunger: 90, thirst: 90, energy: 90, social: 30 }
  outside!.inventory.food = 3
  return { world, inside: inside!, outside: outside! }
}

function aimAt(world: WorldState, human: Human, partner: Human, kind: 'socialize' | 'share_food'): void {
  human.activity = {
    ...idle(world.tick),
    kind,
    target: { ...human.position },
    targetId: partner.id,
    seeking: true,
  }
}

describe('a human inside a solid shelter (D-077)', () => {
  it('is inside only while resting in a shelter past its first tick, and only with the flag on', () => {
    const on = scene(true)
    expect(isInside(on.world, on.inside)).toBe(true)
    expect(isInside(on.world, on.outside)).toBe(false)
    on.inside.activity.workTicks = 0
    expect(isInside(on.world, on.inside)).toBe(false)
    on.inside.activity = { ...on.inside.activity, workTicks: 1, targetId: null }
    expect(isInside(on.world, on.inside)).toBe(false)
    const off = scene(false)
    expect(isInside(off.world, off.inside)).toBe(false)
  })

  it('is not in the percepts of others, but sees them; with the flag off it stays in view', () => {
    const on = scene(true)
    expect(perceive(on.world, on.outside).humans).toEqual([])
    expect(perceive(on.world, on.inside).humans.map((h) => h.id)).toEqual([on.outside.id])
    on.inside.activity.workTicks = 0
    expect(perceive(on.world, on.outside).humans.map((h) => h.id)).toEqual([on.inside.id])
    const off = scene(false)
    expect(perceive(off.world, off.outside).humans.map((h) => h.id)).toEqual([off.inside.id])
  })

  it('cannot be invited: the initiator gives up quietly, as when no answer comes', () => {
    const { world, inside, outside } = scene(true)
    aimAt(world, outside, inside, 'socialize')
    const events: SimEvent[] = []
    advanceSocialize(world, outside, events, false)
    expect(events).toEqual([])
    expect(outside.activity).toEqual(idle(world.tick))
    expect(outside.memory.humans[inside.id]?.lastInteractionTick).toBe(world.tick)
    expect(inside.memory.experiences).toEqual([])
    expect(inside.activity.kind).toBe('rest')
  })

  it('is invited as before with the flag off', () => {
    const { world, inside, outside } = scene(false)
    aimAt(world, outside, inside, 'socialize')
    const events: SimEvent[] = []
    advanceSocialize(world, outside, events, false)
    expect(events.map((e) => e.type)).toEqual(['human.invited'])
  })

  it('does not answer an invitation already on its way and stays inside', () => {
    const { world, inside, outside } = scene(true)
    aimAt(world, outside, inside, 'socialize')
    outside.activity.workTicks = 1
    const events: SimEvent[] = []
    for (let i = 0; i < 3; i++) events.push(...tick(world).events)
    expect(events.filter((e) => SOCIAL.includes(e.type))).toEqual([])
    expect(inside.activity.kind).toBe('rest')
    expect(outside.activity.kind).not.toBe('socialize')
  })

  it('gets no food: the giver stops with nothing given or recorded', () => {
    const { world, inside, outside } = scene(true)
    aimAt(world, outside, inside, 'share_food')
    const events: SimEvent[] = []
    advanceShare(world, outside, events)
    expect(events).toEqual([])
    expect([outside.inventory.food, inside.inventory.food]).toEqual([3, 0])
    expect(outside.activity).toEqual(idle(world.tick))
    expect(outside.memory.humans[inside.id]).toBeUndefined()
  })

  it('gets food as before with the flag off', () => {
    const { world, inside, outside } = scene(false)
    aimAt(world, outside, inside, 'share_food')
    const events: SimEvent[] = []
    advanceShare(world, outside, events)
    expect(events.map((e) => e.type)).toEqual(['human.shared_food'])
  })

  it('ends a running conversation once, through the usual end, when it goes in', () => {
    const { world, inside, outside } = scene(true)
    outside.activity = {
      ...idle(world.tick),
      kind: 'converse',
      target: { ...outside.position },
      targetId: inside.id,
      seeking: true,
      workTicks: 3,
      conversationTicks: 10,
    }
    const events: SimEvent[] = []
    advanceConversation(world, outside, events)
    expect(events.map((e) => e.type)).toEqual(['human.conversed'])
    expect(events[0]!.data).toMatchObject({ completed: false })
    expect(outside.activity).toEqual(idle(world.tick))
    expect(inside.activity.kind).toBe('rest')
  })

  it('comes back into view when its rest ends', () => {
    const { world, inside, outside } = scene(true)
    inside.needs = { hunger: 100, thirst: 100, energy: world.config.actions.restUntil - 0.1, social: 100 }
    const events = tick(world).events
    expect(events.some((e) => e.type === 'human.rested' && e.actors[0] === inside.id)).toBe(true)
    expect(isInside(world, inside)).toBe(false)
    expect(perceive(world, outside).humans.map((h) => h.id)).toEqual([inside.id])
  })

  it('comes out when it chooses another activity, and is seen again', () => {
    const { world, inside, outside } = scene(true)
    inside.needs = { hunger: 5, thirst: 5, energy: 50, social: 100 }
    tick(world)
    expect(inside.activity.kind).not.toBe('rest')
    expect(isInside(world, inside)).toBe(false)
    expect(perceive(world, outside).humans.map((h) => h.id)).toEqual([inside.id])
  })
})
