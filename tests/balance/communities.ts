import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { summarizeGroups } from '../../src/simulation/communityView'
import { COMMUNITIES_CONFIG } from '../../src/simulation/engine/config'
import { createWorld, type WorldConfig } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { DeathCause, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { TICKS_PER_DAY } from '../../src/simulation/human/life'
import { effectiveConfidence } from '../../src/simulation/memory/heard'
import { homeArea, settledHome } from '../../src/simulation/memory/memory'
import { listHumans } from '../../src/simulation/selectors'
import { distance, toIndex } from '../../src/shared/utils/grid'

/**
 * What one communities run measures (V3_COMMUNITIES.md section 12). Everything here only reads the
 * world between ticks. The judgement is in `communitiesGate.ts`.
 */

export type ArmId = 'off' | 'on' | 'settle'

export interface RunSpec {
  seed: number
  preset: PresetId
  arm: ArmId
  founders: number
  ticks: number
}

/** A sum and its count, so that runs can be pooled. */
export interface Pooled {
  sum: number
  count: number
}

/** The world at the end of one day. */
export interface DaySample {
  day: number
  living: number
  /** Living holders of each group id, largest first. */
  groupSizes: number[]
  /** Entries in the member lists of the living, and those naming a living holder of the same id. */
  believed: number
  trueBeliefs: number
  /** The same for entries the holder confirmed itself (no `fromId`). */
  believedFirst: number
  trueFirst: number
  /** Wrong entries that name a dead human. */
  believedDead: number
  /** Distance in tiles over all pairs of living holders of one id. */
  pairs: Pooled
  /** The same between the homes the two believe in, for pairs where both have one. */
  homePairs: Pooled
}

/** What became of the second-hand facts told. */
export interface RelayFates {
  confirmed: number
  /** The listener saw the tile and the place was not there. */
  refuted: number
  /** The same place was then told by someone who saw it. */
  replaced: number
  expired: number
  /** Pushed out of a full memory, or gone within the tick it was told. */
  evicted: number
  holderDied: number
  pending: number
}

export interface RunResult {
  spec: RunSpec
  /** Hash of the whole final state, to compare with a run without the observer. */
  hash: string
  deaths: Record<DeathCause, number>
  births: number
  aliveAtEnd: number
  /** All `human.conversed` events, and those that were not interrupted. */
  conversations: number
  completedConversations: number
  /** Living humans summed over ticks, in days. */
  humanDays: number
  told: { direct: number; secondHand: number }
  confirmed: { direct: number; secondHand: number }
  relayFates: RelayFates
  groups: { founded: number; joined: number; split: number; lost: number; cold: number; moved: number }
  /** Tick of the first founding, or null. */
  firstGroupTick: number | null
  days: DaySample[]
  /** As `DaySample.pairs`, but sampled every hour and summed over the run. */
  hourlyPairs: Pooled
}

const TICKS_PER_HOUR = TICKS_PER_DAY / 24

/** FNV-1a. */
export function hashText(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.codePointAt(i)!, 0x01000193)
  return (h >>> 0).toString(16)
}

export function hashWorld(world: WorldState): string {
  return hashText(JSON.stringify(world))
}

/** A New Game world with the founder count set directly, as `tickCost.ts` does. */
export function configFor({ seed, preset, arm, founders }: RunSpec): WorldConfig {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  sim.humanCount = founders
  delete sim.communities
  if (arm !== 'off') sim.communities = { ...COMMUNITIES_CONFIG, settle: arm === 'settle' }
  return { seed, sim }
}

function membersByGroup(world: WorldState): Human[][] {
  const groups = summarizeGroups(world)?.groups ?? []
  return groups.map((group) => group.memberIds.map((id) => world.humans[id]!))
}

/** Sums the distance between every pair. Humans without a position are left out. */
function pairDistances(world: WorldState, groups: Human[][], positionOf: (human: Human) => Human['position'] | undefined): Pooled {
  const result: Pooled = { sum: 0, count: 0 }
  for (const members of groups) {
    const at = members.map(positionOf).filter((pos) => pos !== undefined)
    for (let i = 0; i < at.length; i++) {
      for (let j = i + 1; j < at.length; j++) {
        result.sum += distance(world.map, at[i]!, at[j]!)
        result.count++
      }
    }
  }
  return result
}

export function memberPairs(world: WorldState): Pooled {
  return pairDistances(world, membersByGroup(world), (human) => human.position)
}

/** Where the human's own decisions say its home is. */
function homeOf(world: WorldState, { memory, position }: Human): Human['position'] | undefined {
  return homeArea(memory, world.map, position, settledHome(memory, world.map, world.config))?.pos
}

export function sampleDay(world: WorldState): DaySample {
  const groups = membersByGroup(world)
  const entries = listHumans(world).flatMap((human) => {
    const { group } = human.memory
    if (!group) return []
    return Object.entries(group.members).map(([id, { fromId }]) => ({
      first: fromId === undefined,
      dead: world.humans[id] === undefined,
      holds: world.humans[id]?.memory.group?.id === group.id,
    }))
  })
  return {
    day: world.tick / TICKS_PER_DAY,
    living: Object.keys(world.humans).length,
    groupSizes: groups.map((members) => members.length),
    believed: entries.length,
    trueBeliefs: entries.filter((e) => e.holds).length,
    believedFirst: entries.filter((e) => e.first).length,
    trueFirst: entries.filter((e) => e.first && e.holds).length,
    believedDead: entries.filter((e) => e.dead).length,
    pairs: pairDistances(world, groups, (human) => human.position),
    homePairs: pairDistances(world, groups, (human) => homeOf(world, human)),
  }
}

function emptyResult(spec: RunSpec): RunResult {
  return {
    spec,
    hash: '',
    deaths: { old_age: 0, hunger: 0, thirst: 0, wolf: 0, removed: 0 },
    births: 0,
    aliveAtEnd: 0,
    conversations: 0,
    completedConversations: 0,
    humanDays: 0,
    told: { direct: 0, secondHand: 0 },
    confirmed: { direct: 0, secondHand: 0 },
    relayFates: { confirmed: 0, refuted: 0, replaced: 0, expired: 0, evicted: 0, holderDied: 0, pending: 0 },
    groups: { founded: 0, joined: 0, split: 0, lost: 0, cold: 0, moved: 0 },
    firstGroupTick: null,
    days: [],
    hourlyPairs: { sum: 0, count: 0 },
  }
}

export function countEvents(result: RunResult, events: readonly SimEvent[]): void {
  for (const event of events) {
    switch (event.type) {
      case 'human.born': result.births++; break
      case 'human.died': result.deaths[event.data.cause]++; break
      case 'human.conversed':
        result.conversations++
        if (event.data.completed) result.completedConversations++
        break
      case 'human.shared_knowledge': result.told[event.data.secondHand ? 'secondHand' : 'direct']++; break
      case 'human.confirmed_knowledge': result.confirmed[event.data.secondHand ? 'secondHand' : 'direct']++; break
      case 'human.founded_group':
        result.groups.founded++
        result.firstGroupTick ??= event.tick
        break
      case 'human.joined_group': result.groups.joined++; break
      case 'human.split_group': result.groups.split++; break
      case 'human.left_group': result.groups[event.data.reason]++; break
    }
  }
}

/** Second-hand facts held after the last tick, as `human id|fact key`, with what is needed to judge their end. */
type HeldRelays = Map<string, { humanId: string; key: string; fact: Human['memory']['heard'][string] }>

function heldRelays(world: WorldState): HeldRelays {
  const held: HeldRelays = new Map()
  for (const { id, memory } of listHumans(world)) {
    for (const [key, fact] of Object.entries(memory.heard)) {
      if (fact.sourceId !== undefined) held.set(`${id}|${key}`, { humanId: id, key, fact })
    }
  }
  return held
}

/** Counts how the second-hand facts gone since the last tick ended. A seen tile counts as refuted; `finishFates` takes the confirmed ones out. */
export function trackFates(fates: RelayFates, world: WorldState, before: HeldRelays, now: HeldRelays): void {
  for (const [id, { humanId, key, fact }] of before) {
    if (now.has(id)) continue
    const holder = world.humans[humanId]
    if (!holder) fates.holderDied++
    else if (holder.memory.heard[key]) fates.replaced++
    else if (holder.memory.tiles[toIndex(world.map, fact.pos)] !== null) fates.refuted++
    else if (effectiveConfidence(fact, world.tick, world.config.social.knowledge) <= 0) fates.expired++
    else fates.evicted++
  }
}

/** The event says what was confirmed. What was told but never seen held went at once. */
export function finishFates(result: RunResult, pending: number): void {
  const fates = result.relayFates
  fates.confirmed = result.confirmed.secondHand
  fates.refuted -= fates.confirmed
  fates.pending = pending
  const known = Object.values(fates).reduce((a, b) => a + b, 0)
  fates.evicted += result.told.secondHand - known
}

/** Runs one world and measures it. Only `tick` changes the world. */
export function measureRun(spec: RunSpec): RunResult {
  const world = createWorld(configFor(spec))
  const result = emptyResult(spec)
  let humanTicks = 0
  let held: HeldRelays = new Map()
  while (world.tick < spec.ticks) {
    countEvents(result, tick(world).events)
    humanTicks += Object.keys(world.humans).length
    if (spec.arm === 'off') {
      if (world.tick % TICKS_PER_DAY === 0) result.days.push(sampleDay(world))
      continue
    }
    const now = heldRelays(world)
    trackFates(result.relayFates, world, held, now)
    held = now
    if (world.tick % TICKS_PER_DAY === 0) result.days.push(sampleDay(world))
    if (world.tick % TICKS_PER_HOUR === 0) {
      const { sum, count } = memberPairs(world)
      result.hourlyPairs.sum += sum
      result.hourlyPairs.count += count
    }
  }
  finishFates(result, held.size)
  result.humanDays = humanTicks / TICKS_PER_DAY
  result.aliveAtEnd = Object.keys(world.humans).length
  result.hash = hashWorld(world)
  return result
}

/** The same world without any observer. */
export function plainHash(spec: RunSpec): string {
  const world = createWorld(configFor(spec))
  while (world.tick < spec.ticks) tick(world)
  return hashWorld(world)
}
