import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { floodFill, toIndex, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { answerInvitation, socializeTargets } from '../../src/simulation/ai/social'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { clearDeclines, noteDecline, wasDeclined } from '../../src/simulation/engine/systems/answers'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { idle, type Activity } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import type { Percepts } from '../../src/simulation/perception/perceive'
import { listHumans } from '../../src/simulation/selectors'
import { affinityDelta, compatibility } from '../../src/simulation/social/affinity'
import { conversationLength, endLongChase } from '../../src/simulation/social/conversation'
import { manhattan } from '../../src/simulation/social/pairs'

const SOCIAL_TYPES = [
  'human.invited',
  'human.declined',
  'human.conversation_started',
  'human.conversed',
]

function run(world: WorldState, ticks: number, until: (e: SimEvent[]) => boolean = () => false) {
  const events: SimEvent[] = []
  for (let i = 0; i < ticks; i++) {
    events.push(...tick(world).events)
    if (until(events)) break
  }
  return events
}

const social = (events: SimEvent[]) => events.filter((e) => SOCIAL_TYPES.includes(e.type))
const has = (type: string) => (events: SimEvent[]) => events.some((e) => e.type === type)

/** Two humans who know the whole map, four tiles apart on a straight row of grass. */
function pairWorld(seed = 1): { world: WorldState; a: Human; b: Human } {
  const world = createWorld({ seed })
  const [a, b, ...rest] = listHumans(world)
  for (const other of rest) delete world.humans[other.id]
  // Somewhere connected to the rest of the world, so that water can be walked to.
  const reached = floodFill(world.map, world.spawnPoints[0]!, (p) => {
    return world.map.tiles[toIndex(world.map, p)] === 'grass'
  })
  const grass = (x: number, y: number) => reached[toIndex(world.map, { x, y })]
  let start: TilePos | null = null
  for (let y = 0; y < world.map.height && !start; y++) {
    for (let x = 0; x + 4 < world.map.width && !start; x++) {
      if ([0, 1, 2, 3, 4].every((dx) => grass(x + dx, y))) start = { x, y }
    }
  }
  a!.position = { ...start! }
  b!.position = { x: start!.x + 4, y: start!.y }
  for (const human of [a!, b!]) {
    human.memory.tiles = [...world.map.tiles]
    human.needs = { hunger: 90, thirst: 90, energy: 90, social: 30 }
    human.personality.sociability = 0.8
  }
  return { world, a: a!, b: b! }
}

/** Busy resting, so that it does not start a Socialize of its own. */
function resting(world: WorldState, human: Human): void {
  human.needs.energy = 50
  human.activity = { ...idle(world.tick), kind: 'rest', target: { ...human.position } }
}

describe('conversation', () => {
  it('completes a conversation that raises social need and changes the relationship', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    const events = run(world, 200, has('human.conversed'))

    const steps = social(events)
    expect(steps.map((e) => e.type)).toEqual([
      'human.invited',
      'human.conversation_started',
      'human.conversed',
    ])
    for (const e of steps) expect(e.actors).toEqual([a.id, b.id])
    const done = steps.at(-1)!
    if (done.type !== 'human.conversed') throw new Error('unreachable')
    expect(done.data).toMatchObject({ completed: true })
    expect(done.data.ticks).toBeGreaterThanOrEqual(world.config.social.conversationTicksMin)

    expect(a.needs.social).toBeGreaterThan(50)
    expect(b.needs.social).toBeGreaterThan(50)
    const [ab, ba] = [a.memory.humans[b.id]!, b.memory.humans[a.id]!]
    expect(ab.affinity).toBeCloseTo(done.data.affinityChange[0])
    expect(ba.affinity).toBeCloseTo(done.data.affinityChange[1])
    expect(ab.affinity).not.toBe(0)
    expect(ab.familiarity).toBe(5)
    expect(ba.familiarity).toBe(5)
    expect(ab.lastInteractionTick).toBe(done.tick)
    expect(ba.lastInteractionTick).toBe(done.tick)
    expect(a.memory.experiences.at(-1)).toMatchObject({ type: 'conversed', withId: b.id })
    expect(b.memory.experiences.at(-1)).toMatchObject({ type: 'conversed', withId: a.id })
    expect(a.activity.kind).not.toBe('converse')
    expect(b.activity.kind).not.toBe('converse')
  })

  it('lets the partner decline, and the initiator waits before asking again', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    b.needs.social = 100
    b.personality.sociability = 0.1
    const events = run(world, 200, has('human.declined'))

    expect(social(events).map((e) => [e.type, e.actors])).toEqual([
      ['human.invited', [a.id, b.id]],
      ['human.declined', [b.id, a.id]],
    ])
    const declinedAt = world.tick
    expect(a.memory.humans[b.id]!.lastInteractionTick).toBe(declinedAt)
    expect(b.memory.humans[a.id]!.lastInteractionTick).toBe(declinedAt)
    expect(a.memory.experiences.at(-1)).toMatchObject({ type: 'was_declined', withId: b.id })
    expect(b.memory.experiences.at(-1)).toMatchObject({ type: 'declined', withId: a.id })
    expect(a.activity.kind).toBe('idle')

    const retryAfter = world.config.social.retryAfterTicks
    const later = run(world, retryAfter - 1)
    expect(later.filter((e) => e.type === 'human.invited')).toEqual([])
  })

  it('ends the conversation early when a survival need becomes critical', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    run(world, 200, has('human.conversation_started'))
    run(world, 3)
    a.needs.thirst = 10
    const events = run(world, 20, has('human.conversed'))

    const done = events.find((e) => e.type === 'human.conversed')
    if (done?.type !== 'human.conversed') throw new Error('no conversed event')
    expect(done.actors).toEqual([a.id, b.id])
    expect(done.data.completed).toBe(false)
    expect(done.data.ticks).toBeGreaterThan(0)
    expect(done.data.ticks).toBeLessThan(world.config.social.conversationTicksMax)
    expect(a.activity).toMatchObject({ kind: 'drink', reason: 'priority' })
    expect(b.activity.kind).not.toBe('converse')
    expect(a.memory.humans[b.id]!.lastInteractionTick).toBe(done.tick)
  })

  it('ends the conversation once when both humans leave for critical needs in the same tick', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    run(world, 200, has('human.conversation_started'))
    run(world, 3)
    const before = [a.needs.social, b.needs.social]
    a.needs.thirst = 10
    b.needs.thirst = 10
    const events = run(world, 30)

    const ended = events.filter((e) => e.type === 'human.conversed')
    expect(ended).toHaveLength(1)
    const done = ended[0]!
    if (done.type !== 'human.conversed') throw new Error('unreachable')
    expect(done.actors).toEqual([a.id, b.id])
    expect(done.data.completed).toBe(false)
    expect(done.data.ticks).toBeGreaterThan(0)
    expect(done.data.ticks).toBeLessThan(world.config.social.conversationTicksMax)
    const [ab, ba] = [a.memory.humans[b.id]!, b.memory.humans[a.id]!]
    expect(ab.affinity).toBeCloseTo(done.data.affinityChange[0])
    expect(ba.affinity).toBeCloseTo(done.data.affinityChange[1])
    expect(ab.familiarity).toBeGreaterThan(0)
    expect(ab.familiarity).toBeLessThan(5)
    expect(ba.familiarity).toBe(ab.familiarity)
    expect(ab.lastInteractionTick).toBe(done.tick)
    expect(ba.lastInteractionTick).toBe(done.tick)
    expect(before[0]).toBeGreaterThan(30)
    expect(before[1]).toBeGreaterThan(30)
    for (const human of [a, b]) {
      expect(human.activity.kind).not.toBe('converse')
      expect(human.memory.experiences.filter((x) => x.type === 'conversed')).toHaveLength(1)
    }
  })

  it('turns a mutual invitation into one conversation led by the lower id', () => {
    const { world, a, b } = pairWorld()
    const events = run(world, 200, has('human.conversed'))

    const steps = social(events)
    expect(steps.map((e) => e.type)).toEqual([
      'human.invited',
      'human.conversation_started',
      'human.conversed',
    ])
    expect(steps[0]!.actors).toEqual([a.id, b.id])
    expect(steps.at(-1)).toMatchObject({ data: { completed: true } })
  })
})

/** `human` already on its way to `partner` as initiator, starting this tick. */
function socializing(world: WorldState, human: Human, partner: Human, workTicks = 0): void {
  human.activity = {
    ...idle(world.tick),
    kind: 'socialize',
    target: { ...human.position },
    targetId: partner.id,
    seeking: true,
    workTicks,
  }
}

describe('socialize hardening', () => {
  it('does not invite again after following a partner who stepped away', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    // a has already invited b (workTicks > 0); b is now four tiles away.
    socializing(world, a, b, 2)
    const events = run(world, 50, has('human.conversation_started'))

    expect(social(events).map((e) => e.type)).toEqual(['human.conversation_started'])
  })

  it('gives up chasing a partner who keeps moving away', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    const reached = floodFill(world.map, a.position, (p) => {
      return world.map.tiles[toIndex(world.map, p)] === 'grass'
    })
    const grass: TilePos[] = []
    for (let y = 0; y < world.map.height; y++) {
      for (let x = 0; x < world.map.width; x++) {
        if (reached[toIndex(world.map, { x, y })]) grass.push({ x, y })
      }
    }
    socializing(world, a, b)
    const startedTick = world.tick
    const { maxChaseTicks } = world.config.social
    const events: SimEvent[] = []
    for (let i = 0; i < maxChaseTicks + 10 && a.activity.kind === 'socialize'; i++) {
      events.push(...tick(world).events)
      // b steps to another tile three steps from a, never letting a arrive beside it.
      b.position = {
        ...grass.find(
          (p) => manhattan(p, a.position) === 3 && (p.x !== b.position.x || p.y !== b.position.y),
        )!,
      }
    }

    expect(a.activity.kind).not.toBe('socialize')
    expect(world.tick - startedTick).toBe(maxChaseTicks + 1)
    expect(a.memory.humans[b.id]!.lastInteractionTick).toBe(world.tick)
    expect(social(events)).toEqual([])
  })

  it('records no decline for an invitation whose initiator turned away this tick', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    b.position = { x: a.position.x + 1, y: a.position.y }
    b.needs.social = 100
    b.personality.sociability = 0.1
    socializing(world, a, b)
    // a (lower id, decides first) leaves for water before b answers.
    a.needs.thirst = 10
    const events = run(world, 1)

    expect(a.activity).toMatchObject({ kind: 'drink', reason: 'priority' })
    expect(social(events)).toEqual([])
    expect(b.memory.experiences.filter((x) => x.type === 'declined')).toEqual([])
    expect(b.memory.humans[a.id]?.lastInteractionTick ?? null).toBeNull()
  })

  it('records no decline when a higher-id initiator turns away after the answer', () => {
    const { world, a, b } = pairWorld()
    // a (lower id) decides first and declines b, then b leaves for water.
    resting(world, a)
    a.needs.social = 100
    a.personality.sociability = 0.1
    b.position = { x: a.position.x + 1, y: a.position.y }
    socializing(world, b, a)
    b.needs.thirst = 10
    const events = run(world, 1)

    expect(b.activity).toMatchObject({ kind: 'drink', reason: 'priority' })
    expect(social(events)).toEqual([])
    expect(a.memory.experiences.filter((x) => x.type === 'declined')).toEqual([])
    expect(a.memory.humans[b.id]?.lastInteractionTick ?? null).toBeNull()
  })

  it('reports a decline even when no experiences are kept', () => {
    const { world, a, b } = pairWorld()
    world.config = { ...world.config, experienceCapacity: 0 }
    resting(world, b)
    b.needs.social = 100
    b.personality.sociability = 0.1
    const events = run(world, 200, has('human.declined'))

    expect(social(events).map((e) => e.type)).toEqual(['human.invited', 'human.declined'])
    expect(a.activity.kind).toBe('idle')
    expect(b.memory.humans[a.id]!.lastInteractionTick).toBe(world.tick)
  })

  it('does not count ticks spent waiting for an answer towards the chase limit', () => {
    const { world, a, b } = pairWorld()
    const { maxChaseTicks } = world.config.social
    socializing(world, a, b, 3)
    a.activity.path = [{ x: a.position.x + 1, y: a.position.y }]
    world.tick += maxChaseTicks + 3
    // maxChaseTicks + 3 ticks since it began, 3 of them spent waiting: not over yet.
    expect(endLongChase(world, a)).toBe(false)
    world.tick += 1
    expect(endLongChase(world, a)).toBe(true)
    expect(a.activity.kind).toBe('idle')
    expect(a.memory.humans[b.id]!.lastInteractionTick).toBe(world.tick)
  })

  it.each([
    ['still inviting', 90],
    ['turned away for water', 10],
  ])(
    'a partner who declines does not invite the initiator back in the same tick (%s)',
    (_, initiatorThirst) => {
      const { world, a, b } = pairWorld()
      // a: idle, lonely enough to seek company, but declines (sociability 0 at social 50).
      a.needs.social = 50
      a.personality = { curiosity: 0, sociability: 0, diligence: 0, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 }
      b.position = { x: a.position.x + 1, y: a.position.y }
      socializing(world, b, a)
      b.needs.thirst = initiatorThirst
      const events = run(world, 1)

      expect(a.activity.kind === 'socialize' && a.activity.targetId === b.id).toBe(false)
      expect(events.filter((e) => e.type === 'human.invited')).toEqual(
        initiatorThirst > 20 ? [expect.objectContaining({ actors: [b.id, a.id] })] : [],
      )
    },
  )

  it('does not read a timeout in a mutual invitation as a decline', () => {
    const { world, a, b } = pairWorld()
    b.position = { x: a.position.x + 1, y: a.position.y }
    // Both invite each other; a, acting first, runs out of patience in this action phase.
    socializing(world, a, b, world.config.social.answerTimeoutTicks)
    socializing(world, b, a)
    world.tick += 1
    const events: SimEvent[] = []
    actionSystem(world, events)

    expect(a.activity.kind).toBe('idle')
    expect(a.memory.humans[b.id]!.lastInteractionTick).toBe(world.tick)
    expect(events.filter((e) => e.type === 'human.declined')).toEqual([])
    expect(b.memory.experiences.filter((x) => x.type === 'was_declined')).toEqual([])
  })
})

describe('decline record', () => {
  it('holds a decline only for the tick it was given in', () => {
    const world = createWorld({ seed: 1 })
    noteDecline(world, 'human-1', 'human-2')
    expect(wasDeclined(world, 'human-1', 'human-2')).toBe(true)
    expect(wasDeclined(world, 'human-2', 'human-1')).toBe(false)
    world.tick += 1
    expect(wasDeclined(world, 'human-1', 'human-2')).toBe(false)
    noteDecline(world, 'human-1', 'human-2')
    clearDeclines(world)
    expect(wasDeclined(world, 'human-1', 'human-2')).toBe(false)
  })
})

describe('conversationLength', () => {
  const { social } = DEFAULT_CONFIG
  const { conversationTicksMin: min, conversationTicksMax: max } = social

  it('stays in the configured range, varies, and ignores the order of the pair', () => {
    const lengths = Array.from({ length: 300 }, (_, t) =>
      conversationLength(social, 'human-1', 'human-2', t),
    )
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(min)
    expect(Math.max(...lengths)).toBeLessThanOrEqual(max)
    expect(new Set(lengths).size).toBeGreaterThan(5)
    expect(conversationLength(social, 'human-2', 'human-1', 7)).toBe(
      conversationLength(social, 'human-1', 'human-2', 7),
    )
  })

  it('gives both sides the same planned length and ends the conversation at it', () => {
    const { world, a, b } = pairWorld()
    resting(world, b)
    run(world, 200, has('human.conversation_started'))
    const planned = a.activity.conversationTicks
    expect(planned).toBeGreaterThanOrEqual(min)
    expect(planned).toBeLessThanOrEqual(max)
    expect(b.activity.conversationTicks).toBe(planned)
    const events = run(world, max + 5, has('human.conversed'))
    const done = events.find((e) => e.type === 'human.conversed')
    if (done?.type !== 'human.conversed') throw new Error('no conversed event')
    expect(done.data.completed).toBe(true)
    expect(done.data.ticks).toBe(planned)
  })
})

describe('affinity', () => {
  it('scales the noise with the share of the conversation that took place', () => {
    const { social } = DEFAULT_CONFIG
    const rng = createRng(3)
    // Compatibility 0.5 leaves only the noise.
    const short = Array.from({ length: 200 }, () => Math.abs(affinityDelta(0.5, 1, 15, social, rng)))
    const full = Array.from({ length: 200 }, () =>
      Math.abs(affinityDelta(0.5, 15, 15, social, rng)),
    )
    const bound = social.affinityNoise / 15
    expect(Math.max(...short)).toBeLessThanOrEqual(bound)
    expect(Math.max(...full)).toBeGreaterThan(bound)
  })

  it('rates identical traits as fully compatible and opposite ones as not', () => {
    const t = { curiosity: 0.2, sociability: 0.8, diligence: 0.5, caution: 1, courage: 0.5, generosity: 0.5, patience: 0.5 }
    const opposite = { curiosity: 1, sociability: 0, diligence: 0.5, caution: 0, courage: 0.5, generosity: 0.5, patience: 0.5 }
    expect(compatibility(t, t)).toBe(1)
    expect(compatibility(t, opposite)).toBeCloseTo(1 - (0.8 + 0.8 + 0 + 1) / 4)
  })
})

/** A decision input built by hand: a map of known grass and whatever is in view. */
function handInput(
  seen: Percepts['humans'],
  {
    activity = idle(0),
    memory = grassMemory(),
    social = 30,
    critical = [] as Human['status']['critical'],
  }: { activity?: Activity; memory?: Memory; social?: number; critical?: Human['status']['critical'] } = {},
): DecisionInput {
  return {
    self: {
      id: 'human-5',
      personality: { curiosity: 0.5, sociability: 0.8, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { hunger: 90, thirst: 90, energy: 90, social },
      position: { x: 10, y: 10 },
      inventory: { food: 0, wood: 0 },
      status: { critical, speedMultiplier: 1 },
      activity,
    },
    percepts: { tiles: [], food: [], trees: [], shelters: [], humans: seen },
    memory,
    config: DEFAULT_CONFIG,
    tick: 1000,
    rng: createRng(1),
  }
}

function grassMemory(): Memory {
  const memory = createMemory(DEFAULT_CONFIG.mapSize ** 2)
  memory.tiles.fill('grass')
  return memory
}

const seenHuman = (
  id: string,
  pos: TilePos,
  activity: Activity['kind'] = 'idle',
  targetId: string | null = null,
) => ({ id, pos, activity, targetId })

describe('knowledge boundary', () => {
  it('chooses partners only from humans in view who are free and not recently met', () => {
    const memory = grassMemory()
    const known = (lastInteractionTick: number | null) => ({
      lastSeenTick: 0,
      lastSeenPos: { x: 0, y: 0 },
      affinity: 0,
      familiarity: 0,
      lastInteractionTick,
    })
    memory.humans['human-1'] = known(null) // remembered but not in view
    memory.humans['human-2'] = known(950) // talked 50 ticks ago
    memory.humans['human-3'] = known(800)
    const input = handInput(
      [
        seenHuman('human-2', { x: 12, y: 10 }),
        seenHuman('human-3', { x: 13, y: 10 }),
        seenHuman('human-4', { x: 10, y: 13 }, 'converse', 'human-7'),
        seenHuman('human-6', { x: 8, y: 10 }, 'socialize', 'human-9'),
        seenHuman('human-8', { x: 10, y: 8 }, 'drink'),
        seenHuman('human-10', { x: 10, y: 7 }, 'socialize', 'human-5'),
      ],
      { memory },
    )
    expect(socializeTargets(input).map((t) => t.id)).toEqual(['human-3', 'human-10'])
  })

  it('searches routes only to the nearest few free humans, ties by id', () => {
    const input = handInput([
      seenHuman('human-9', { x: 15, y: 10 }),
      seenHuman('human-2', { x: 10, y: 14 }),
      seenHuman('human-7', { x: 12, y: 10 }),
      seenHuman('human-12', { x: 10, y: 13 }),
      seenHuman('human-3', { x: 10, y: 7 }),
    ])
    expect(DEFAULT_CONFIG.social.maxCandidates).toBe(3)
    expect(socializeTargets(input).map((t) => t.id)).toEqual(['human-3', 'human-7', 'human-12'])
  })

  it('keeps looking past unreachable nearer humans for a reachable one', () => {
    const memory = grassMemory()
    // A wall of water at x = 12 cuts off everyone to the east.
    const { mapSize } = DEFAULT_CONFIG
    for (let y = 0; y < mapSize; y++) {
      memory.tiles[toIndex({ width: mapSize, height: mapSize }, { x: 12, y })] = 'water'
    }
    const input = handInput(
      [
        seenHuman('human-1', { x: 13, y: 10 }),
        seenHuman('human-2', { x: 13, y: 9 }),
        seenHuman('human-3', { x: 13, y: 11 }),
        seenHuman('human-9', { x: 10, y: 5 }),
      ],
      { memory },
    )
    expect(socializeTargets(input).map((t) => t.id)).toEqual(['human-9'])
  })

  it('cannot reach a partner across unknown tiles', () => {
    const memory = createMemory(DEFAULT_CONFIG.mapSize ** 2)
    const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
    memory.tiles[toIndex(size, { x: 10, y: 10 })] = 'grass'
    const input = handInput([seenHuman('human-3', { x: 13, y: 10 })], { memory })
    expect(socializeTargets(input)).toEqual([])
  })
})

describe('answer', () => {
  const inviter = (id: string, pos: TilePos = { x: 11, y: 10 }) =>
    seenHuman(id, pos, 'socialize', 'human-5')

  it('answers only an inviter standing beside it', () => {
    expect(answerInvitation(handInput([inviter('human-3', { x: 12, y: 10 })]))).toBeNull()
    expect(answerInvitation(handInput([inviter('human-3')]))).toEqual({
      initiatorId: 'human-3',
      accept: true,
    })
  })

  it('answers the lowest id when several invite at once', () => {
    const input = handInput([inviter('human-12'), inviter('human-3', { x: 10, y: 11 })])
    expect(answerInvitation(input)?.initiatorId).toBe('human-3')
  })

  it('declines when a survival need is critical, when content or while drinking', () => {
    expect(answerInvitation(handInput([inviter('human-3')], { critical: ['thirst'] }))).toEqual({
      initiatorId: 'human-3',
      accept: false,
    })
    expect(answerInvitation(handInput([inviter('human-3')], { social: 100 }))?.accept).toBe(false)
    const drinking = { ...idle(0), kind: 'drink' as const }
    expect(answerInvitation(handInput([inviter('human-3')], { activity: drinking }))?.accept).toBe(
      false,
    )
  })

  it('ignores invitations while conversing or seeking someone else', () => {
    const converse = { ...idle(0), kind: 'converse' as const, targetId: 'human-7' }
    const seeking = { ...idle(0), kind: 'socialize' as const, targetId: 'human-7', seeking: true }
    expect(answerInvitation(handInput([inviter('human-3')], { activity: converse }))).toBeNull()
    expect(answerInvitation(handInput([inviter('human-3')], { activity: seeking }))).toBeNull()
  })

  it('in a mutual invitation, only the higher id accepts', () => {
    const towards = (id: string) => ({
      ...idle(0),
      kind: 'socialize' as const,
      targetId: id,
      seeking: true,
    })
    // human-5 is higher than human-3 and accepts; it is lower than human-12 and waits.
    expect(
      answerInvitation(handInput([inviter('human-3')], { activity: towards('human-3') })),
    ).toEqual({ initiatorId: 'human-3', accept: true })
    expect(
      answerInvitation(handInput([inviter('human-12')], { activity: towards('human-12') })),
    ).toBeNull()
  })
})

describe('whole simulation', () => {
  it('aims Socialize and conversations only at humans in memory', () => {
    const violations: string[] = []
    let conversations = 0
    for (let seed = 0; seed < 5; seed++) {
      const world = createWorld({ seed })
      for (let t = 0; t < 3000; t++) {
        conversations += tick(world).events.filter((e) => e.type === 'human.conversed').length
        for (const human of listHumans(world)) {
          const { kind, targetId, target } = human.activity
          if (kind !== 'socialize' && kind !== 'converse') continue
          const unknownTile = target && human.memory.tiles[toIndex(world.map, target)] === null
          if (!human.memory.humans[targetId!] || unknownTile) {
            violations.push(`seed ${seed} tick ${t} ${human.id}`)
          }
        }
      }
    }
    expect(violations).toEqual([])
    expect(conversations).toBeGreaterThan(0)
  }, 120_000)

  // On a 64 x 64 map the humans meet often enough to talk within the run.
  it('is deterministic with social behavior active, including after serialization', () => {
    const sim: SimConfig = {
      ...DEFAULT_CONFIG,
      mapSize: 64,
      lake: { ...DEFAULT_CONFIG.lake, count: 1 },
      groves: { ...DEFAULT_CONFIG.groves, count: 4 },
    }
    const a = createWorld({ seed: 7, sim })
    const b = createWorld({ seed: 7, sim })
    const types: string[] = []
    for (let i = 0; i < 1500; i++) {
      types.push(...tick(a).events.map((e) => e.type))
      tick(b)
    }
    const restored: WorldState = JSON.parse(JSON.stringify(b))
    for (let i = 0; i < 1500; i++) {
      types.push(...tick(a).events.map((e) => e.type))
      tick(restored)
    }
    expect(JSON.stringify(restored)).toBe(JSON.stringify(a))
    expect(types).toContain('human.conversed')
  })
})
