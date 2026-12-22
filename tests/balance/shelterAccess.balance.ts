import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { SHELTER_ACCESS_CONFIG, type ShelterAccessConfig } from '../../src/simulation/engine/config'
import { birthSystem } from '../../src/simulation/human/birth'
import { lifeSystem } from '../../src/simulation/human/life'
import { applyCommands } from '../../src/simulation/engine/commands'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { animalSystem } from '../../src/simulation/engine/systems/animals'
import { decisionSystem } from '../../src/simulation/engine/systems/decision'
import { memorySystem } from '../../src/simulation/engine/systems/memory'
import { needsSystem } from '../../src/simulation/engine/systems/needs'
import { perceptionSystem } from '../../src/simulation/engine/systems/perception'
import { resourceSystem } from '../../src/simulation/engine/systems/resources'
import { wolfSystem } from '../../src/simulation/engine/systems/wolves'
import { distanceSquared } from '../../src/shared/utils/grid'
import type { DeathCause, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { areKin, coParentIndex } from '../../src/simulation/human/kin'
import { restsOutdoors } from '../../src/simulation/world/workSpots'

/**
 * T-045 PR 3 measurement (SHELTER_ACCESS.md section 10): New Game worlds with shelter access on and
 * the same seed with it off, run in one process and alternated tick by tick, so both arms see the
 * same machine load. The two arms part ways after the first request, so they are not one world:
 * read per-seed ranges, not only totals. Skipped unless `BALANCE_SHELTER=1`:
 *   BALANCE_SHELTER=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-9 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/shelterAccess.balance.ts
 * `BALANCE_TICKS` defaults to 43 200. `BALANCE_FROM` (file paths, one per line) skips the run and
 * writes the summary of those parts.
 *
 * Requests are counted from outside, with no new code in `src/simulation`: a human whose activity
 * carries `askShelterId` at the start of a tick is "asking"; a `human.conversed` event whose
 * initiator is that human is an answered or interrupted request, one whose initiator is the other
 * party is a request dropped by the mutual-invitation rule (SHELTER_ACCESS.md 9.11 item 8).
 */
declare const process: { env: Record<string, string | undefined> }
declare const performance: { now(): number }

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string
  writeFileSync(path: string, text: string): void
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

export interface ArmMetrics {
  births: number
  humansEver: number
  deaths: Partial<Record<DeathCause, number>>
  aliveAtEnd: number
  /** Human-ticks spent resting outdoors (`restsOutdoors`), and all human-ticks. */
  outdoorTicks: number
  humanTicks: number
  /** Rest ticks under way, split by whether the human is builder or kin of a builder of any shelter. */
  kinRestTicks: number
  kinOutdoorTicks: number
  otherRestTicks: number
  otherOutdoorTicks: number
  attacks: number
  built: number
  conversations: number
  /** Whole tick and `decisionSystem` alone, in milliseconds over the run. */
  ms: number
  decisionMs: number
}

export interface AccessCounts {
  /** Request episodes: a human carries `askShelterId` for one or more ticks, then stops. */
  requestsStarted: number
  /** Episodes that reached a `converse` activity (the human got next to the host). */
  requestsReached: number
  /** Episodes that ended with no `human.conversed` event: the human gave up or died on the way. */
  requestsAbandoned: number
  /** Abandoned episodes by the first matching cause, read from the world after the tick (approximate). */
  abandonCauses: Record<string, number>
  /** Abandoned episodes by the requester's new activity kind. */
  abandonNewKind: Record<string, number>
  /** Ticks the abandoned episodes lasted, summed. */
  abandonTicks: number
  /** Request conversations that ran to the end, and that ended early. */
  requestsCompleted: number
  requestsInterrupted: number
  /** Request conversations led by the host (mutual invitation), so the request was lost. */
  requestsDropped: number
  granted: number
  refused: number
  /** Allowed humans turned away from a full shelter. */
  turnedAway: number
  /** Humans granted a shelter that never rested in it afterwards, by the end of the run. */
  grantsNeverUsed: number
  /** Distinct humans granted at least once, and refused at least once. */
  grantedHumans: number
  refusedHumans: number
}

export interface ShelterMetrics {
  seed: number
  ticks: number
  on: ArmMetrics & AccessCounts
  off: ArmMetrics
}

function seedRange(text: string | undefined): number[] {
  const [first, last] = text ? text.split('-').map(Number) : [0, 9]
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

/** `BALANCE_GRANT=5` sets both grant thresholds, for the tuning round. */
function grantOverride(): Partial<ShelterAccessConfig> {
  const value = Number(process.env.BALANCE_GRANT)
  const grant = value > 0 ? { grantMinAffinity: value, grantMinFamiliarity: value } : {}
  // BALANCE_VARIANT=reserved turns on kin beds (D-085); BALANCE_RESERVED sets how many.
  if (process.env.BALANCE_VARIANT === 'reserved') return { ...grant, kinReservedPlaces: Number(process.env.BALANCE_RESERVED ?? 1) }
  return grant
}

function emptyArm(): ArmMetrics {
  return {
    births: 0, humansEver: 0, deaths: {}, aliveAtEnd: 0, outdoorTicks: 0, humanTicks: 0,
    kinRestTicks: 0, kinOutdoorTicks: 0, otherRestTicks: 0, otherOutdoorTicks: 0,
    attacks: 0, built: 0, conversations: 0, ms: 0, decisionMs: 0,
  }
}

function emptyCounts(): AccessCounts {
  return {
    requestsStarted: 0, requestsReached: 0, requestsAbandoned: 0, abandonCauses: {}, abandonNewKind: {}, abandonTicks: 0, requestsCompleted: 0, requestsInterrupted: 0, requestsDropped: 0,
    granted: 0, refused: 0, turnedAway: 0, grantsNeverUsed: 0, grantedHumans: 0, refusedHumans: 0,
  }
}

/** `tick()` system by system, with `decisionSystem` timed apart. */
export function tickTimed(world: WorldState): { events: SimEvent[]; decisionMs: number } {
  const events: SimEvent[] = []
  applyCommands(world, [], events)
  world.tick += 1
  needsSystem(world, events)
  lifeSystem(world, events)
  const percepts = perceptionSystem(world)
  memorySystem(world, percepts, events)
  const start = performance.now()
  decisionSystem(world, percepts)
  const decisionMs = performance.now() - start
  actionSystem(world, events)
  birthSystem(world, events)
  resourceSystem(world)
  animalSystem(world)
  wolfSystem(world, events)
  return { events, decisionMs }
}

function countEvents(arm: ArmMetrics, events: readonly SimEvent[]): void {
  for (const event of events) {
    if (event.type === 'human.died') arm.deaths[event.data.cause] = (arm.deaths[event.data.cause] ?? 0) + 1
    else if (event.type === 'human.born') arm.births++
    else if (event.type === 'human.attacked') arm.attacks++
    else if (event.type === 'structure.built') arm.built++
    else if (event.type === 'human.conversed') arm.conversations++
  }
}

function addIds(world: WorldState, ids: Set<string>): void {
  for (const id of Object.keys(world.humans)) ids.add(id)
}

function countOutdoor(world: WorldState, arm: ArmMetrics): void {
  const records = world.population?.records ?? {}
  const index = coParentIndex(records)
  const builders = Object.values(world.structures).flatMap((s) => (s.builderId === null ? [] : [s.builderId]))
  for (const human of Object.values(world.humans)) {
    arm.humanTicks++
    const outdoors = restsOutdoors(human)
    if (outdoors) arm.outdoorTicks++
    const { activity } = human
    if (activity.kind !== 'rest' || activity.workTicks === 0) continue
    const kin = builders.some((b) => b === human.id || areKin(records, human.id, b, index))
    if (kin) {
      arm.kinRestTicks++
      if (outdoors) arm.kinOutdoorTicks++
    } else {
      arm.otherRestTicks++
      if (outdoors) arm.otherOutdoorTicks++
    }
  }
}

/** What a request looked like when the tick began, which is what the decision of that tick saw. */
interface AskSnapshot {
  hostId: string
  distanceSquared: number
  hostKind: string
  hostTargetId: string | null
  hostInShelter: boolean
}

/** Humans that carry a shelter request at the start of a tick, with the state their decision will see. */
function askers(world: WorldState): Map<string, AskSnapshot> {
  const out = new Map<string, AskSnapshot>()
  for (const human of Object.values(world.humans)) {
    if (human.activity.askShelterId === undefined) continue
    const hostId = human.activity.targetId ?? ''
    const host = world.humans[hostId]
    if (host === undefined) continue
    out.set(human.id, {
      hostId,
      distanceSquared: distanceSquared(world.map, human.position, host.position),
      hostKind: host.activity.kind,
      hostTargetId: host.activity.targetId,
      hostInShelter: host.activity.kind === 'rest' && host.activity.targetId !== null,
    })
  }
  return out
}

interface RequestTrack {
  grantedHumans: Set<string>
  refusedHumans: Set<string>
  /** `human|shelter` pairs granted and not yet rested in. */
  unused: Set<string>
  /** Open request episodes by human id; `reached` is set once the human converses. */
  episodes: Map<string, { reached: boolean; host: string; start: number }>
}

/** First matching cause of an abandoned request, from the state the deciding tick saw. */
function recordAbandon(
  world: WorldState,
  human: Human,
  episode: { start: number },
  seen: AskSnapshot | undefined,
  on: AccessCounts,
): void {
  const lasted = world.tick - episode.start
  const radius = world.config.visionRadius
  let cause = 'unexplained_idle'
  if (seen === undefined) cause = 'host_gone'
  else if (lasted >= world.config.social.maxChaseTicks) cause = 'chase_limit'
  else if (seen.hostInShelter) cause = 'host_in_shelter'
  else if (seen.distanceSquared > radius * radius) cause = 'host_out_of_view'
  else if (['converse', 'drink', 'eat'].includes(seen.hostKind) || (seen.hostKind === 'socialize' && seen.hostTargetId !== human.id)) {
    cause = 'host_busy'
  } else if (human.activity.kind === 'converse') cause = 'role_swap_to_partner'
  else if (human.activity.kind !== 'idle') cause = 'preempted'
  on.abandonCauses[cause] = (on.abandonCauses[cause] ?? 0) + 1
  on.abandonNewKind[human.activity.kind] = (on.abandonNewKind[human.activity.kind] ?? 0) + 1
  on.abandonTicks += lasted
}

function countRequests(
  world: WorldState,
  events: readonly SimEvent[],
  before: ReadonlyMap<string, AskSnapshot>,
  on: AccessCounts,
  track: RequestTrack,
): void {
  for (const event of events) {
    if (event.type === 'human.conversed') {
      const [initiator, partner] = event.actors
      if (before.has(initiator!)) {
        if (event.data.completed) on.requestsCompleted++
        else on.requestsInterrupted++
      } else if (before.has(partner!)) {
        on.requestsDropped++
      }
    } else if (event.type === 'human.shelter_granted') {
      on.granted++
      const requester = event.actors[1]!
      track.grantedHumans.add(requester)
      track.unused.add(`${requester}|${event.data.shelterId}`)
    } else if (event.type === 'human.shelter_refused') {
      on.refused++
      track.refusedHumans.add(event.actors[1]!)
    } else if (event.type === 'human.shelter_turned_away') {
      on.turnedAway++
    }
  }
  const conversing = new Set<string>()
  for (const event of events) {
    if (event.type === 'human.conversed') conversing.add(event.actors[0]!)
  }
  for (const human of Object.values(world.humans)) {
    const { kind, targetId, askShelterId } = human.activity
    if (kind === 'rest' && targetId !== null) track.unused.delete(`${human.id}|${targetId}`)
    const open = track.episodes.get(human.id)
    if (askShelterId !== undefined) {
      if (open === undefined) {
        track.episodes.set(human.id, { reached: false, host: human.activity.targetId ?? '', start: world.tick })
        on.requestsStarted++
      }
      const episode = track.episodes.get(human.id)!
      if (human.activity.targetId !== null) episode.host = human.activity.targetId
      if (kind === 'converse' && !episode.reached) {
        episode.reached = true
        on.requestsReached++
      }
    } else if (open !== undefined) {
      track.episodes.delete(human.id)
      if (!conversing.has(human.id)) {
        on.requestsAbandoned++
        recordAbandon(world, human, open, before.get(human.id), on)
      }
    }
  }
  for (const id of track.episodes.keys()) {
    if (!(id in world.humans)) {
      track.episodes.delete(id)
      on.requestsAbandoned++
      on.abandonCauses.requester_died = (on.abandonCauses.requester_died ?? 0) + 1
    }
  }
}

export function measure(seed: number, ticks: number, preset: PresetId): ShelterMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  const onSim = structuredClone(sim)
  onSim.shelterAccess = { ...SHELTER_ACCESS_CONFIG, ...grantOverride() }
  const onWorld = createWorld({ seed, sim: onSim })
  const offWorld = createWorld({ seed, sim })
  const on: ShelterMetrics['on'] = { ...emptyArm(), ...emptyCounts() }
  const off = emptyArm()
  const idsOn = new Set<string>()
  const idsOff = new Set<string>()
  const track: RequestTrack = { grantedHumans: new Set(), refusedHumans: new Set(), unused: new Set(), episodes: new Map() }
  for (let i = 0; i < ticks; i++) {
    addIds(onWorld, idsOn)
    addIds(offWorld, idsOff)
    const before = askers(onWorld)
    // Alternate which arm goes first, so neither always runs on a warmer cache.
    const order = i % 2 === 0 ? (['on', 'off'] as const) : (['off', 'on'] as const)
    for (const arm of order) {
      const world = arm === 'on' ? onWorld : offWorld
      const metrics = arm === 'on' ? on : off
      const start = performance.now()
      const { events, decisionMs } = tickTimed(world)
      metrics.ms += performance.now() - start
      metrics.decisionMs += decisionMs
      countEvents(metrics, events)
      countOutdoor(world, metrics)
      if (arm === 'on') countRequests(world, events, before, on, track)
    }
  }
  addIds(onWorld, idsOn)
  addIds(offWorld, idsOff)
  on.humansEver = idsOn.size
  off.humansEver = idsOff.size
  on.aliveAtEnd = Object.keys(onWorld.humans).length
  off.aliveAtEnd = Object.keys(offWorld.humans).length
  on.grantedHumans = track.grantedHumans.size
  on.refusedHumans = track.refusedHumans.size
  on.grantsNeverUsed = track.unused.size
  return { seed, ticks, on, off }
}

function mergeCounts(parts: Record<string, number>[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const part of parts) for (const [key, n] of Object.entries(part)) out[key] = (out[key] ?? 0) + n
  return out
}

const CAUSES = ['old_age', 'hunger', 'thirst', 'wolf', 'removed'] as const

/** Totals over seeds, and per-seed lists so a noisy total can be read against its range. */
export function summarizeShelter(results: ShelterMetrics[]) {
  const sum = (pick: (r: ShelterMetrics) => number) => results.reduce((a, r) => a + pick(r), 0)
  const each = (pick: (r: ShelterMetrics) => number) => results.map(pick)
  const deaths = (arm: 'on' | 'off', cause: DeathCause) => sum((r) => r[arm].deaths[cause] ?? 0)
  const outdoorShare = (arm: 'on' | 'off') => sum((r) => r[arm].outdoorTicks) / Math.max(1, sum((r) => r[arm].humanTicks))
  const perHumanUs = (arm: 'on' | 'off') => (1000 * sum((r) => r[arm].ms)) / Math.max(1, sum((r) => r[arm].humanTicks))
  const decisionUs = (arm: 'on' | 'off') => (1000 * sum((r) => r[arm].decisionMs)) / Math.max(1, sum((r) => r[arm].humanTicks))
  return {
    seeds: results.length,
    outdoorShareOn: outdoorShare('on'),
    outdoorShareOff: outdoorShare('off'),
    outdoorShareRatio: outdoorShare('on') / Math.max(1e-9, outdoorShare('off')),
    outdoorSharePerSeed: results.map((r) => [r.on.outdoorTicks / Math.max(1, r.on.humanTicks), r.off.outdoorTicks / Math.max(1, r.off.humanTicks)]),
    attacksOn: sum((r) => r.on.attacks),
    attacksOff: sum((r) => r.off.attacks),
    attacksPerSeed: results.map((r) => [r.on.attacks, r.off.attacks]),
    builtOn: sum((r) => r.on.built),
    builtOff: sum((r) => r.off.built),
    builtPerSeed: results.map((r) => [r.on.built, r.off.built]),
    conversationsOn: sum((r) => r.on.conversations),
    conversationsOff: sum((r) => r.off.conversations),
    deathsOn: Object.fromEntries(CAUSES.map((c) => [c, deaths('on', c)])),
    deathsOff: Object.fromEntries(CAUSES.map((c) => [c, deaths('off', c)])),
    birthsOn: sum((r) => r.on.births),
    birthsOff: sum((r) => r.off.births),
    humansEverOn: sum((r) => r.on.humansEver),
    humansEverOff: sum((r) => r.off.humansEver),
    aliveAtEndOn: sum((r) => r.on.aliveAtEnd),
    aliveAtEndOff: sum((r) => r.off.aliveAtEnd),
    requestsStarted: sum((r) => r.on.requestsStarted),
    requestsReached: sum((r) => r.on.requestsReached),
    requestsAbandoned: sum((r) => r.on.requestsAbandoned),
    abandonCauses: mergeCounts(results.map((r) => r.on.abandonCauses)),
    abandonNewKind: mergeCounts(results.map((r) => r.on.abandonNewKind)),
    abandonTicksMean: sum((r) => r.on.abandonTicks) / Math.max(1, sum((r) => r.on.requestsAbandoned)),
    requestsCompleted: sum((r) => r.on.requestsCompleted),
    requestsInterrupted: sum((r) => r.on.requestsInterrupted),
    requestsDropped: sum((r) => r.on.requestsDropped),
    granted: sum((r) => r.on.granted),
    refused: sum((r) => r.on.refused),
    grantedPerSeed: each((r) => r.on.granted),
    seedsWithGrant: results.filter((r) => r.on.granted > 0).length,
    grantedHumans: sum((r) => r.on.grantedHumans),
    refusedHumans: sum((r) => r.on.refusedHumans),
    grantsNeverUsed: sum((r) => r.on.grantsNeverUsed),
    turnedAwayOn: sum((r) => r.on.turnedAway),
    tickUsPerHumanOn: perHumanUs('on'),
    tickUsPerHumanOff: perHumanUs('off'),
    tickPerHumanRatio: perHumanUs('on') / Math.max(1e-9, perHumanUs('off')),
    decisionUsPerHumanOn: decisionUs('on'),
    decisionUsPerHumanOff: decisionUs('off'),
    decisionPerHumanRatio: decisionUs('on') / Math.max(1e-9, decisionUs('off')),
  }
}

describe.runIf(process.env.BALANCE_SHELTER === '1')('shelter access measurement harness (T-045 PR 3)', () => {
  it('tickTimed gives the same world as tick()', async () => {
    const { tick } = await import('../../src/simulation/engine/tick')
    const sim = toSimConfig(normalizeOptions({ seed: 2 }))
    sim.shelterAccess = { ...SHELTER_ACCESS_CONFIG }
    const a = createWorld({ seed: 2, sim })
    const b = createWorld({ seed: 2, sim })
    for (let i = 0; i < 300; i++) {
      expect(tickTimed(a).events).toEqual(tick(b).events)
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe.runIf(process.env.BALANCE_SHELTER === '1')('shelter access (T-045 PR 3)', () => {
  it('measures shelter access on against off', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const from = process.env.BALANCE_FROM
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results: ShelterMetrics[] = from
      ? from
          .split('\n')
          .flatMap((file) => (JSON.parse(fs.readFileSync(file, 'utf8')) as { results: ShelterMetrics[] }).results)
          .sort((a, b) => a.seed - b.seed)
      : seedRange(process.env.BALANCE_SEEDS).map((seed) => measure(seed, ticks, preset))
    const text = JSON.stringify({ preset, summary: summarizeShelter(results), results }, null, 2)
    const out = process.env.BALANCE_OUT
    if (out) fs.writeFileSync(out, text)
    expect(results.length).toBeGreaterThan(0)
  })
})
