import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, ToldOutcome, WorldState } from '../../src/simulation/engine/types'
import type { Activity } from '../../src/simulation/human/activity'
import type { Memory } from '../../src/simulation/memory/memory'
import type * as ConversationModule from '../../src/simulation/social/conversation'
import type * as KnowledgeModule from '../../src/simulation/social/knowledge'

/**
 * The cases of `refactorR2Social.test.ts` (R2-4 of T-046), kept apart from the test so the same
 * replays can also be run outside Vitest to measure V8 block coverage of the split functions.
 * Nothing here imports the social modules: the functions come in through `Fns`.
 */

export type SocializeArgs = [WorldState, Human, SimEvent[], boolean]
export type ConverseArgs = [WorldState, Human, SimEvent[]]
export type ShareArgs = [WorldState, Human, Human, SimEvent[], ToldOutcome[] | undefined]

export interface Samples {
  socialize: SocializeArgs[]
  converse: ConverseArgs[]
  share: ShareArgs[]
}

export interface Fns {
  advanceSocialize: typeof ConversationModule.advanceSocialize
  advanceConversation: typeof ConversationModule.advanceConversation
  interruptConversation: typeof ConversationModule.interruptConversation
  factCandidates: typeof KnowledgeModule.factCandidates
  shareKnowledge: typeof KnowledgeModule.shareKnowledge
}

export const MAX_SAMPLES = 40

/** FNV-1a, enough to notice any change in a run. */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.codePointAt(i)!, 0x01000193)
  return (h >>> 0).toString(16)
}

/** Left out of the hashes as in `golden.test.ts`. */
const LEFT_OUT = new Set(['creator', 'builderId', 'level'])

/** Hashes of the world at each tick in `at`; the Creator log and shelter owner data left out. */
export function runHashes(world: WorldState, at: readonly number[]): string[] {
  const hashes: string[] = []
  for (let i = 1; i <= at.at(-1)!; i++) {
    tick(world)
    if (at.includes(i)) hashes.push(hash(JSON.stringify(world, (key, value: unknown) => (LEFT_OUT.has(key) ? undefined : value))))
  }
  return hashes
}

export const v22World = (seed: number) => createWorld({ seed, sim: toSimConfig(normalizeOptions({ seed })) })

/** The v2.2 world with facts told after part of a conversation too, so `told` is true when not completed. */
export function knowledgeWorld(seed: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.social.knowledge.enabled = true
  sim.social.knowledge.minConversationFraction = 0.3
  sim.social.knowledge.minConfidence = 0
  return createWorld({ seed, sim })
}

/** What a social call may change: the two humans, the shelters, the random stream and the events. */
function outcome(world: WorldState, ids: readonly string[], events: SimEvent[]): unknown {
  return { humans: ids.map((id) => world.humans[id] ?? null), structures: world.structures, rng: world.rng, events }
}

/**
 * A world to try one change on: the humans named, the shelters and the random stream are fresh
 * copies, everything else is shared with `base` (the social code changes nothing else).
 */
function fork(base: WorldState, ids: readonly string[]): WorldState {
  const humans = { ...base.humans }
  for (const id of ids) if (humans[id]) humans[id] = structuredClone(humans[id])
  return { ...base, humans, structures: structuredClone(base.structures), rng: [...base.rng] as WorldState['rng'], config: structuredClone(base.config) }
}

/** The tile next to `pos` on the right, folded across the edge. */
function beside(world: WorldState, pos: { x: number; y: number }): { x: number; y: number } {
  return { x: (pos.x + 1) % world.map.width, y: pos.y }
}

/** A tile far from `pos`. */
function far(world: WorldState, pos: { x: number; y: number }): { x: number; y: number } {
  return { x: (pos.x + Math.floor(world.map.width / 2)) % world.map.width, y: (pos.y + 7) % world.map.height }
}

const activityOf = (kind: Activity['kind'], targetId: string | null, seeking: boolean, startedTick: number): Activity => ({
  kind,
  target: null,
  targetId,
  seeking,
  path: [],
  moveProgress: 0,
  workTicks: 0,
  reason: 'utility',
  startedTick,
})

type PartnerSetup = 'asIs' | 'accepted' | 'invitesBack' | 'idle' | 'inside' | 'gone'
const PARTNER: PartnerSetup[] = ['asIs', 'accepted', 'invitesBack', 'idle', 'inside', 'gone']
type Place = 'asIs' | 'beside' | 'far'
const PLACES: Place[] = ['asIs', 'beside', 'far']

/** Sets the partner of an invitation up as named. */
function setPartner(world: WorldState, human: Human, partnerId: string, setup: PartnerSetup): void {
  const partner = world.humans[partnerId]
  if (!partner) return
  if (setup === 'gone') {
    delete world.humans[partnerId]
    return
  }
  if (setup === 'accepted') partner.activity = activityOf('converse', human.id, false, world.tick)
  if (setup === 'invitesBack') partner.activity = activityOf('socialize', human.id, true, world.tick)
  if (setup === 'idle') partner.activity = activityOf('idle', null, false, world.tick)
  if (setup === 'inside') {
    world.config.solidShelters = true
    partner.activity = { ...activityOf('rest', 'shelter-x', false, world.tick), workTicks: 2 }
  }
}

/** Every `advanceSocialize` sample, as taken and with the partner, place, wait and answer changed. */
export function replaySocialize(samples: Samples, fns: Fns): string {
  const out: unknown[] = []
  for (const [index, sample] of samples.socialize.entries()) {
    const [base, self, , declined] = sample
    const partnerId = self.activity.targetId!
    const waits = [self.activity.workTicks, 0, 1, base.config.social.answerTimeoutTicks]
    const asTaken = fork(base, [self.id, partnerId])
    const asTakenEvents: SimEvent[] = []
    fns.advanceSocialize(asTaken, asTaken.humans[self.id]!, asTakenEvents, declined)
    out.push(hash(JSON.stringify(outcome(asTaken, [self.id, partnerId], asTakenEvents))))
    // The full grid on a few samples, one corner of it on the others, to keep the test fast.
    const setups = index % 4 === 0 ? PARTNER : [PARTNER[index % PARTNER.length]!]
    for (const setup of setups) {
      for (const place of PLACES) {
        for (const workTicks of waits) {
          for (const answer of [false, true]) {
            const world = fork(base, [self.id, partnerId])
            const human = world.humans[self.id]!
            const partner = world.humans[partnerId]
            if (partner && place !== 'asIs') partner.position = place === 'beside' ? beside(world, human.position) : far(world, human.position)
            setPartner(world, human, partnerId, setup)
            human.activity.workTicks = workTicks
            const events: SimEvent[] = []
            fns.advanceSocialize(world, human, events, answer)
            out.push(hash(JSON.stringify(outcome(world, [self.id, partnerId], events))))
          }
        }
      }
    }
  }
  return hash(JSON.stringify(out))
}

/** Runs one conversation tick on `world` for `id` and returns the hash of what changed. */
function converseOnce(fns: Fns, world: WorldState, ids: readonly [string, string], interrupt = false): string {
  const [id] = ids
  const events: SimEvent[] = []
  const human = world.humans[id]!
  if (interrupt) fns.interruptConversation(world, human, events)
  else fns.advanceConversation(world, human, events)
  return hash(JSON.stringify(outcome(world, ids, events)))
}

type ConverseSetup = (world: WorldState, self: Human, other: Human | undefined) => void

/** Changes tried on a conversation sample; each reaches `endConversation` another way. */
const CONVERSE_SETUPS: Record<string, ConverseSetup> = {
  asIs: () => {},
  apart: (world, self, other) => {
    if (other) other.position = far(world, self.position)
  },
  lastTick: (world, self, other) => {
    if (!other) return
    other.position = beside(world, self.position)
    other.activity = { ...activityOf('converse', self.id, !self.activity.seeking, world.tick), conversationTicks: self.activity.conversationTicks }
    self.activity.workTicks = (self.activity.conversationTicks ?? 1) - 1
  },
  oldSave: (world, self, other) => {
    delete self.activity.conversationTicks
    if (other) other.position = beside(world, self.position)
  },
  otherLeft: (world, _self, other) => {
    if (other) other.activity = activityOf('idle', null, false, world.tick)
  },
  otherLeftNoTicks: (world, self, other) => {
    self.activity.workTicks = 0
    if (other) other.activity = activityOf('idle', null, false, world.tick)
  },
  otherGone: (world, self) => {
    delete world.humans[self.activity.targetId!]
  },
  noKnowledge: (world, self, other) => {
    world.config.social.knowledge.enabled = false
    if (other) other.position = far(world, self.position)
  },
  toldEarly: (world, self, other) => {
    world.config.social.knowledge.minConversationFraction = 0
    if (other) other.position = far(world, self.position)
  },
  asksShelter: (world, self, other) => {
    const shelterId = Object.keys(world.structures)[0]
    if (shelterId) self.activity.askShelterId = shelterId
    CONVERSE_SETUPS.lastTick!(world, self, other)
  },
  stingy: (world, self, other) => {
    self.personality = { ...self.personality, generosity: 0.1 }
    if (other) other.personality = { ...other.personality, generosity: 0 }
    world.config.social.knowledge.minConversationFraction = 0
    if (other) other.position = far(world, self.position)
  },
}

/** Every conversation sample run on, interrupted from both sides and with each change above. */
export function replayConverse(samples: Samples, fns: Fns): string {
  const out: unknown[] = []
  for (const [base, self] of samples.converse) {
    const otherId = self.activity.targetId!
    for (const [name, setup] of Object.entries(CONVERSE_SETUPS)) {
      for (const interrupt of [false, true]) {
        const world = fork(base, [self.id, otherId])
        setup(world, world.humans[self.id]!, world.humans[otherId])
        out.push(name, converseOnce(fns, world, [self.id, otherId], interrupt))
        if (interrupt && world.humans[otherId]) {
          const again = fork(base, [self.id, otherId])
          setup(again, again.humans[self.id]!, again.humans[otherId])
          out.push(converseOnce(fns, again, [otherId, self.id], true))
        }
      }
    }
  }
  return hash(JSON.stringify(out))
}

type MemoryChange = (memory: Memory, tick: number) => Memory

/** Memories a speaker could have, each one reaching another branch of `factCandidates`. */
const MEMORY_CHANGES: Record<string, MemoryChange> = {
  asIs: (memory) => memory,
  noShelters: (memory) => ({
    ...memory,
    places: Object.fromEntries(Object.entries(memory.places).filter(([, place]) => place.kind !== 'shelter')),
  }),
  noPlaces: (memory) => ({ ...memory, places: {} }),
  noWater: (memory) => ({ ...memory, tiles: memory.tiles.map((t) => (t === 'water' ? null : t)) }),
  nothing: (memory) => ({ ...memory, places: {}, tiles: memory.tiles.map(() => null) }),
  sameAge: (memory) => ({
    ...memory,
    places: Object.fromEntries(
      Object.entries(memory.places).map(([id, place]) => [id, place.kind === 'food' ? { ...place, lastSeenTick: 5, lastKnownAmount: 2 } : place]),
    ),
  }),
  unknownAmounts: (memory) => ({
    ...memory,
    places: Object.fromEntries(
      Object.entries(memory.places).map(([id, place], i) => {
        if (place.kind !== 'food') return [id, place]
        const changed: Memory['places'][string] = { ...place, lastKnownAmount: 0 }
        if (i % 2 === 0) delete changed.lastKnownAmount
        return [id, changed]
      }),
    ),
  }),
}

/** Every speaker memory of the samples, as taken and changed, with other limits and ticks. */
export function replayCandidates(samples: Samples, fns: Fns): string {
  const out: unknown[] = []
  for (const [world, a, b] of samples.share) {
    const config = world.config.social.knowledge
    for (const speaker of [a, b]) {
      for (const change of Object.values(MEMORY_CHANGES)) {
        const memory = change(speaker.memory, world.tick)
        out.push(fns.factCandidates(memory, world.map, speaker.position, world.tick, config))
        out.push(fns.factCandidates(memory, world.map, speaker.position, world.tick + 100_000, config))
        out.push(fns.factCandidates(memory, world.map, speaker.position, world.tick, { ...config, foodCandidates: 1, maxFactAgeTicks: 0 }))
        out.push(fns.factCandidates(memory, world.map, far(world, speaker.position), world.tick, { ...config, foodCandidates: 99 }))
      }
    }
  }
  return hash(JSON.stringify(out))
}

type ShareChange = (world: WorldState, a: Human, b: Human) => void

const setGenerosity = (h: Human, generosity: number) => {
  h.personality = { ...h.personality, generosity }
}

/** Speakers and listeners a fact exchange could have. */
const SHARE_CHANGES: Record<string, ShareChange> = {
  asIs: () => {},
  stingy: (_w, a, b) => {
    setGenerosity(a, 0.05)
    setGenerosity(b, 0.3)
  },
  generous: (_w, a, b) => {
    setGenerosity(a, 0.9)
    setGenerosity(b, 0.5)
  },
  freshListeners: (_w, a, b) => {
    a.memory.heard = {}
    b.memory.heard = {}
    a.memory.places = {}
    b.memory.places = {}
  },
  emptySpeakers: (_w, a, b) => {
    a.memory = { ...a.memory, places: {}, tiles: a.memory.tiles.map(() => null) }
    b.memory = { ...b.memory, places: {}, tiles: b.memory.tiles.map(() => null) }
  },
  strangers: (_w, a, b) => {
    delete a.memory.humans[b.id]
    delete b.memory.humans[a.id]
  },
  oneSpeaker: (_w, a) => {
    a.memory = { ...a.memory, places: {}, tiles: a.memory.tiles.map(() => null) }
  },
  smallHeard: (w, a, b) => {
    w.config.social.knowledge.heardCapacity = 0
    a.memory.places = {}
    b.memory.places = {}
  },
}

/** Every fact exchange sample, as taken, swapped, without outcomes and with each change above. */
export function replayShare(samples: Samples, fns: Fns): string {
  const out: unknown[] = []
  for (const [base, a, b, , outcomes] of samples.share) {
    for (const [name, change] of Object.entries(SHARE_CHANGES)) {
      for (const order of [0, 1, 2]) {
        const world = fork(base, [a.id, b.id])
        const first = world.humans[a.id]!
        const second = world.humans[b.id]!
        change(world, first, second)
        const events: SimEvent[] = []
        const told: ToldOutcome[] = []
        const bonus =
          order === 1
            ? fns.shareKnowledge(world, second, first, events, told)
            : fns.shareKnowledge(world, first, second, events, order === 0 && outcomes ? told : undefined)
        out.push(name, bonus, told, hash(JSON.stringify(outcome(world, [a.id, b.id], events))))
      }
    }
  }
  return hash(JSON.stringify(out))
}
