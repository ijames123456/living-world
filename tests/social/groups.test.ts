import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { COMMUNITIES_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { communitySystem } from '../../src/simulation/engine/systems/community'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { removeHuman } from '../../src/simulation/human/life'
import type { GroupBelief } from '../../src/simulation/memory/groupBelief'
import { knowHuman } from '../../src/simulation/memory/memory'
import { listHumans } from '../../src/simulation/selectors'
import { advanceConversation, interruptConversation } from '../../src/simulation/social/conversation'
import { afterConversation } from '../../src/simulation/social/groups'

// V3_COMMUNITIES.md section 4. With sociability 0.5 the threshold is 15 and the comfortable size 8.

const NOW = 10_000
const HOME = { x: 3, y: 4 }

interface Scene {
  world: WorldState
  a: Human
  b: Human
  c: Human
  d: Human
}

function scene(): Scene {
  const sim = toSimConfig(normalizeOptions({ seed: 5 }))
  sim.communities = structuredClone(COMMUNITIES_CONFIG)
  const world = createWorld({ seed: 5, sim })
  world.tick = NOW
  const [a, b, c, d] = listHumans(world) as [Human, Human, Human, Human]
  for (const human of listHumans(world)) human.personality.sociability = 0.5
  return { world, a, b, c, d }
}

/** `self` knows `other` at these values, last talked with and seen at `tick`. */
function knows(self: Human, other: Human | string, affinity: number, familiarity = 20, tick = NOW): void {
  const known = knowHuman(self.memory, typeof other === 'string' ? other : other.id, tick, HOME)
  Object.assign(known, { affinity, familiarity, lastInteractionTick: tick, lastSeenTick: tick })
}

function like(a: Human, b: Human, affinity = 50): void {
  knows(a, b, affinity)
  knows(b, a, affinity)
}

/** Puts `self` in group `id` with these members, all confirmed at `tick`. */
function belongs(self: Human, id: string, members: string[], tick = NOW - 100): GroupBelief {
  const group: GroupBelief = { id, sinceTick: NOW - 1000, home: { ...HOME }, members: Object.fromEntries(members.map((m) => [m, { tick }])) }
  self.memory.group = group
  return group
}

const strangers = (count: number) => Array.from({ length: count }, (_, i) => `human-9${i}`)

function talk(world: WorldState, a: Human, b: Human): SimEvent[] {
  const events: SimEvent[] = []
  afterConversation(world, a, b, events)
  return events
}

function review(world: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  communitySystem(world, events)
  return events
}

const event = (type: string, actors: Human[], data: object) => ({ tick: NOW, type, actors: actors.map((h) => h.id), data })
const without = (group: GroupBelief | undefined) => Object.keys(group?.members ?? {})

describe('found', () => {
  it('two humans in no group found one around the initiator', () => {
    const { world, a, b } = scene()
    like(a, b)
    const id = `${a.id}:${NOW}`
    expect(talk(world, a, b)).toEqual([event('human.founded_group', [a, b], { groupId: id })])
    expect(a.memory.group).toEqual({ id, sinceTick: NOW, home: a.position, members: { [b.id]: { tick: NOW } } })
    expect(b.memory.group).toEqual({ id, sinceTick: NOW, home: a.position, members: { [a.id]: { tick: NOW } } })
    // Beliefs are separate objects: walking or a change in one mind reaches no other.
    expect(b.memory.group!.home).not.toBe(a.memory.group!.home)
    expect(a.memory.group!.home).not.toBe(a.position)
  })

  it.each<[string, (s: Scene) => void]>([
    ['one side is under the affinity threshold', ({ b, a }) => knows(b, a, 14.9)],
    ['one side is under the familiarity threshold', ({ a, b }) => knows(a, b, 50, 19.9)],
    ['a loner needs more than 15', ({ a, b }) => ((a.personality.sociability = 0), knows(a, b, 19.9))],
  ])('does not when %s', (_, spoil) => {
    const s = scene()
    like(s.a, s.b)
    spoil(s)
    expect(talk(s.world, s.a, s.b)).toEqual([])
    expect([s.a.memory.group, s.b.memory.group]).toEqual([undefined, undefined])
    expect('group' in s.a.memory).toBe(false)
  })

  it('does at exactly the thresholds, lower for a sociable human', () => {
    const { world, a, b } = scene()
    like(a, b, 15)
    b.personality.sociability = 1
    knows(b, a, 10)
    expect(talk(world, a, b)).toHaveLength(1)
  })

  it('leaves a cold group and one that is too big first, as moved', () => {
    const { world, a, b, c } = scene()
    like(a, b)
    knows(a, c, 4.9)
    belongs(a, 'cold', [c.id])
    belongs(b, 'big', strangers(8))
    const groupId = `${a.id}:${NOW}`
    expect(talk(world, a, b)).toEqual([
      event('human.left_group', [a], { groupId: 'cold', reason: 'moved' }),
      event('human.left_group', [b], { groupId: 'big', reason: 'moved' }),
      event('human.founded_group', [a, b], { groupId }),
    ])
  })
})

describe('split', () => {
  it('two open members of one group break away together, with no leave event', () => {
    const { world, a, b } = scene()
    like(a, b)
    belongs(a, 'g', [b.id, ...strangers(7)])
    belongs(b, 'g', [a.id, ...strangers(7)])
    a.personality.sociability = b.personality.sociability = 0.4
    const groupId = `${b.id}:${NOW}`
    expect(talk(world, b, a)).toEqual([event('human.split_group', [b, a], { groupId, fromGroupId: 'g' })])
    expect(a.memory.group).toEqual({ id: groupId, sinceTick: NOW, home: b.position, members: { [b.id]: { tick: NOW } } })
  })

  it('does not when only one of them is open', () => {
    const { world, a, b } = scene()
    like(a, b)
    a.personality.sociability = 0.4
    belongs(a, 'g', [b.id, ...strangers(7)])
    belongs(b, 'g', [a.id])
    expect(talk(world, a, b)).toEqual([])
    expect([a.memory.group!.id, b.memory.group!.id]).toEqual(['g', 'g'])
  })
})

describe('join', () => {
  it.each([true, false])('an open human joins a settled one (newcomer invited: %s)', (invited) => {
    const { world, a, b, c, d } = scene()
    like(a, b)
    const group = belongs(b, 'g', [c.id])
    group.members[d.id] = { tick: NOW - 50, fromId: c.id }
    expect(invited ? talk(world, a, b) : talk(world, b, a)).toEqual([event('human.joined_group', [a, b], { groupId: 'g' })])
    // The member heard about d from c, so it does not pass d on: one hop.
    expect(a.memory.group).toEqual({
      id: 'g',
      sinceTick: NOW,
      home: HOME,
      members: { [b.id]: { tick: NOW }, [c.id]: { tick: NOW - 100, fromId: b.id } },
    })
    expect(b.memory.group!.members[a.id]).toEqual({ tick: NOW })
    expect(b.memory.group!.sinceTick).toBe(NOW - 1000)
  })

  it('leaves an old cold group first, as moved', () => {
    const { world, a, b, c } = scene()
    like(a, b)
    knows(a, c, 0)
    belongs(a, 'old', [c.id])
    belongs(b, 'g', [])
    expect(talk(world, a, b)).toEqual([
      event('human.left_group', [a], { groupId: 'old', reason: 'moved' }),
      event('human.joined_group', [a, b], { groupId: 'g' }),
    ])
    expect(without(a.memory.group)).toEqual([b.id])
  })

  it('does not join a group that is at the comfortable size of the member', () => {
    const { world, a, b } = scene()
    like(a, b)
    belongs(b, 'g', strangers(7)) // 8 with itself: not open, but no room either
    expect(talk(world, a, b)).toEqual([])
    expect(a.memory.group).toBeUndefined()
    belongs(b, 'g', strangers(6))
    expect(talk(world, a, b)).toHaveLength(1)
  })

  it('changes nothing between two settled members of different groups', () => {
    const { world, a, b, c } = scene()
    like(a, b)
    belongs(a, 'g', [c.id])
    belongs(b, 'h', [c.id])
    expect(talk(world, a, b)).toEqual([])
    expect([a.memory.group!.id, b.memory.group!.id]).toEqual(['g', 'h'])
  })
})

describe('who belongs', () => {
  it('same group: refreshes the pair and exchanges first-hand entries only', () => {
    const { world, a, b, c, d } = scene()
    belongs(a, 'g', [b.id, c.id])
    const of = belongs(b, 'g', [a.id])
    of.members[d.id] = { tick: NOW - 10, fromId: c.id }
    expect(talk(world, a, b)).toEqual([])
    expect(a.memory.group!.members).toEqual({ [b.id]: { tick: NOW }, [c.id]: { tick: NOW - 100 } })
    expect(b.memory.group!.members).toEqual({
      [a.id]: { tick: NOW },
      [d.id]: { tick: NOW - 10, fromId: c.id },
      [c.id]: { tick: NOW - 100, fromId: a.id },
    })
  })

  it('ignores a claim older than the own last interaction with that person', () => {
    const { world, a, b, c } = scene()
    belongs(a, 'g', [b.id, c.id])
    belongs(b, 'g', [a.id])
    knows(b, c, 50, 20, NOW - 99)
    talk(world, a, b)
    expect(without(b.memory.group)).toEqual([a.id])
    b.memory.humans[c.id]!.lastInteractionTick = NOW - 100
    talk(world, a, b)
    expect(without(b.memory.group)).toEqual([a.id, c.id])
  })

  it('takes a newer claim and keeps its own entry over an older one', () => {
    const { world, a, b, c, d } = scene()
    const mine = belongs(a, 'g', [b.id])
    mine.members[c.id] = { tick: NOW - 10 }
    mine.members[d.id] = { tick: NOW - 500 }
    const theirs = belongs(b, 'g', [a.id])
    theirs.members[c.id] = { tick: NOW - 300 }
    theirs.members[d.id] = { tick: NOW - 200 }
    talk(world, a, b)
    expect(a.memory.group!.members).toMatchObject({ [c.id]: { tick: NOW - 10 }, [d.id]: { tick: NOW - 200, fromId: b.id } })
    expect(b.memory.group!.members).toMatchObject({ [c.id]: { tick: NOW - 10, fromId: a.id }, [d.id]: { tick: NOW - 200 } })
    // Never itself.
    expect(a.id in a.memory.group!.members || b.id in b.memory.group!.members).toBe(false)
  })

  it('different or no group: each drops the other', () => {
    const { world, a, b, c } = scene()
    belongs(a, 'g', [b.id, c.id])
    belongs(b, 'h', [a.id, c.id])
    expect(talk(world, a, b)).toEqual([])
    expect([without(a.memory.group), without(b.memory.group)]).toEqual([[c.id], [c.id]])
    belongs(a, 'g', [b.id, c.id])
    delete b.memory.group
    talk(world, b, a)
    expect(without(a.memory.group)).toEqual([c.id])
    expect(b.memory.group).toBeUndefined()
  })

  it('members may disagree: one who left still counts for those who have not heard', () => {
    const { world, a, b, c } = scene()
    belongs(a, 'g', [b.id, c.id])
    belongs(b, 'g', [a.id, c.id])
    belongs(c, 'g', [a.id, b.id])
    delete c.memory.group
    talk(world, a, c)
    expect([without(a.memory.group), without(b.memory.group)]).toEqual([[b.id], [a.id, c.id]])
    // a talked with c after b's news of it, so b cannot bring c back.
    knows(a, c, 0)
    talk(world, a, b)
    expect(without(a.memory.group)).toEqual([b.id])
    expect(without(b.memory.group)).toEqual([a.id, c.id])
  })
})

describe('daily review', () => {
  /** `a` in a group with `b`, due for review now. */
  function due(): Scene {
    const s = scene()
    s.a.memory.group = { id: 'g', sinceTick: NOW - COMMUNITIES_CONFIG.reviewEveryTicks, home: HOME, members: { [s.b.id]: { tick: NOW - 1440 } } }
    return s
  }

  it('lapses a member neither seen nor confirmed for forgetMemberTicks', () => {
    const { world, a, b, c, d } = due()
    const { members } = a.memory.group!
    const limit = COMMUNITIES_CONFIG.forgetMemberTicks
    knows(a, c, 50, 20, NOW - limit)
    knows(a, d, 50, 20, NOW - limit + 1)
    members[c.id] = { tick: NOW - limit }
    members[d.id] = { tick: NOW - limit }
    members['human-99'] = { tick: NOW - limit - 5, fromId: b.id }
    expect(review(world)).toEqual([])
    expect(without(a.memory.group)).toEqual([b.id, d.id])
  })

  it('leaves as lost when no entry remains', () => {
    const { world, a, b } = due()
    a.memory.group!.members[b.id]!.tick = NOW - 7200
    expect(review(world)).toEqual([event('human.left_group', [a], { groupId: 'g', reason: 'lost' })])
    expect('group' in a.memory).toBe(false)
  })

  it('leaves as cold under leaveBelow, but not at it', () => {
    const { world, a, b, c } = due()
    knows(a, b, 14)
    knows(a, c, -4)
    a.memory.group!.members[c.id] = { tick: NOW }
    expect(review(world)).toEqual([])
    knows(a, c, -4.1)
    expect(review(world)).toEqual([event('human.left_group', [a], { groupId: 'g', reason: 'cold' })])
  })

  it('does not feel cold about members it never talked with', () => {
    const { world, a, b } = due()
    a.memory.humans[b.id] = { lastSeenTick: NOW, lastSeenPos: HOME, affinity: -50, familiarity: 0, lastInteractionTick: NOW }
    expect(review(world)).toEqual([])
  })

  it('runs only every reviewEveryTicks after sinceTick', () => {
    const { world, a } = due()
    a.memory.group!.members = {}
    for (const sinceTick of [NOW, NOW - 1439, NOW - 1441]) {
      a.memory.group!.sinceTick = sinceTick
      expect(review(world)).toEqual([])
    }
    a.memory.group!.sinceTick = NOW - 2880
    expect(review(world)).toHaveLength(1)
  })

  it.each(['old_age', 'removed'] as const)('a member gone by %s stays believed in until it lapses, then the group ends silently', (cause) => {
    const { world, a, b } = due()
    belongs(b, 'g', [a.id])
    removeHuman(world, b.id, cause, [])
    expect(review(world)).toEqual([])
    expect(without(a.memory.group)).toEqual([b.id])
    world.tick = a.memory.group!.sinceTick + 5 * COMMUNITIES_CONFIG.reviewEveryTicks + 1440
    expect(review(world).map((e) => [e.type, e.data])).toEqual([['human.left_group', { groupId: 'g', reason: 'lost' }]])
    expect(listHumans(world).every((human) => human.memory.group === undefined)).toBe(true)
  })
})

describe('the hook in the conversation', () => {
  /** `a` invited `b`; they stand side by side with one tick of 5 left. */
  function talking(): Scene {
    const s = scene()
    const { a, b } = s
    like(a, b)
    b.position = { x: a.position.x + 1, y: a.position.y }
    a.activity = { ...idle(NOW), kind: 'converse', targetId: b.id, seeking: true, workTicks: 4, conversationTicks: 5 }
    b.activity = { ...idle(NOW), kind: 'converse', targetId: a.id, seeking: false, workTicks: 4, conversationTicks: 5 }
    return s
  }

  it('decides after affinity is updated, and reports after human.conversed', () => {
    const { world, a, b } = talking()
    // Fifteen familiarity plus one full conversation reaches the threshold of 20.
    a.memory.humans[b.id]!.familiarity = b.memory.humans[a.id]!.familiarity = 20 - world.config.social.familiarityPerConversation
    const events: SimEvent[] = []
    advanceConversation(world, a, events)
    expect(events.map((e) => e.type).filter((type) => type !== 'human.shared_knowledge')).toEqual(['human.conversed', 'human.founded_group'])
  })

  it('does nothing after an interrupted one', () => {
    const { world, a, b } = talking()
    const events: SimEvent[] = []
    interruptConversation(world, a, events)
    expect(events.at(-1)).toMatchObject({ type: 'human.conversed', data: { completed: false } })
    expect([a.memory.group, b.memory.group]).toEqual([undefined, undefined])
  })

  it('does nothing when off, and never draws', () => {
    const { world, a, b } = scene()
    like(a, b)
    const rng = structuredClone(world.rng)
    talk(world, a, b)
    expect(world.rng).toEqual(rng)
    delete a.memory.group
    delete b.memory.group
    delete world.config.communities
    const before = structuredClone(world)
    expect(talk(world, a, b)).toEqual([])
    expect(review(world)).toEqual([])
    expect(world).toEqual(before)
  })
})
