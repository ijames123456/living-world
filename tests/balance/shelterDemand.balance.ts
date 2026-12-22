import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { createShelterAccess } from '../../src/simulation/world/shelterAccess'
import { occupantsOf } from '../../src/simulation/world/shelters'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { restsOutdoors } from '../../src/simulation/world/workSpots'

/**
 * T-045 step 0 for 4a (upgrade levels): how often would a bigger shelter have mattered? One New
 * Game world per seed with the shipped shelter access (D-085), no game code changed. Skipped
 * unless `BALANCE_DEMAND=1`:
 *   BALANCE_DEMAND=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-19 BALANCE_OUT=demand.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/shelterDemand.balance.ts
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  writeFileSync(path: string, text: string): void
}

export interface DemandMetrics {
  seed: number
  ticks: number
  /** Turned away from a full shelter, split by whether the human is family of that shelter. */
  kinTurnedAway: number
  strangerTurnedAway: number
  /** Distinct family humans turned away at least once. */
  kinHumansTurnedAway: number
  /** First tick `maxShelters` shelters stood, or -1. */
  maxSheltersTick: number
  builtEver: number
  /** Shelter-ticks with every bed taken, and shelter-ticks in all. */
  fullShelterTicks: number
  shelterTicks: number
  /** Human-ticks holding at least `buildWoodCost` wood, all and after `maxShelters` was reached. */
  woodRichTicks: number
  woodRichAfterMaxTicks: number
  humanTicksAfterMax: number
  /** Mean wood carried per human over the run. */
  meanWood: number
  humanTicks: number
  peakAlive: number
  /** Kin episodes: first turn-away of a family human with none open. How each one ended. */
  kinEpisodes: number
  /** Another shelter had a free bed for that human when it was turned away. */
  kinEpisodesOtherFree: number
  /** Resolved by: rested in a shelter, rested outdoors, died, or neither within the window. */
  kinEndedInShelter: number
  kinEndedOutdoors: number
  kinEndedDied: number
  kinEndedOther: number
  /** Episodes that ended outdoors although another shelter had a free bed at the start. */
  kinOutdoorsDespiteFree: number
  /** Ticks from turn-away to the end, summed over resolved episodes. */
  kinEpisodeTicks: number
}

/** Ticks to wait for a turned-away human to rest somewhere before the episode counts as `other`. */
const EPISODE_WINDOW = 600

interface Episode {
  start: number
  otherFree: boolean
}

/** Whether a shelter other than `skipId` has a bed free for `humanId`. */
function otherFreeBed(world: WorldState, humanId: string, skipId: string): boolean {
  const access = createShelterAccess(world)
  if (access === null) return false
  return Object.values(world.structures).some(
    (s) => s.id !== skipId && occupantsOf(world, s.id) < access.placesFor(humanId, s),
  )
}

function resolveEpisodes(world: WorldState, open: Map<string, Episode>, m: DemandMetrics): void {
  for (const [id, episode] of open) {
    const human = world.humans[id]
    let end: 'died' | 'shelter' | 'outdoors' | 'other' | null = null
    if (human === undefined) end = 'died'
    else if (human.activity.kind === 'rest' && human.activity.targetId !== null) end = 'shelter'
    else if (restsOutdoors(human)) end = 'outdoors'
    else if (world.tick - episode.start > EPISODE_WINDOW) end = 'other'
    if (end === null) continue
    open.delete(id)
    m.kinEpisodeTicks += world.tick - episode.start
    if (end === 'died') m.kinEndedDied++
    else if (end === 'shelter') m.kinEndedInShelter++
    else if (end === 'other') m.kinEndedOther++
    else {
      m.kinEndedOutdoors++
      if (episode.otherFree) m.kinOutdoorsDespiteFree++
    }
  }
}

function sampleShelters(world: WorldState, m: DemandMetrics): void {
  for (const shelter of Object.values(world.structures)) {
    m.shelterTicks++
    if (occupantsOf(world, shelter.id) >= world.config.shelterCapacity) m.fullShelterTicks++
  }
}

function sampleHumans(world: WorldState, m: DemandMetrics, afterMax: boolean, wood: { total: number }): void {
  const cost = world.config.actions.buildWoodCost
  for (const human of Object.values(world.humans)) {
    m.humanTicks++
    wood.total += human.inventory.wood
    if (afterMax) m.humanTicksAfterMax++
    if (human.inventory.wood >= cost) {
      m.woodRichTicks++
      if (afterMax) m.woodRichAfterMaxTicks++
    }
  }
}

function countTurnedAway(world: WorldState, events: readonly SimEvent[], m: DemandMetrics, kinHumans: Set<string>, open: Map<string, Episode>): void {
  const access = createShelterAccess(world)
  for (const event of events) {
    if (event.type !== 'human.shelter_turned_away') continue
    const humanId = event.actors[0]!
    const shelter = world.structures[event.data.shelterId]
    if (shelter === undefined || access === null) continue
    if (access.placesFor(humanId, shelter) >= world.config.shelterCapacity) {
      m.kinTurnedAway++
      kinHumans.add(humanId)
      if (!open.has(humanId)) {
        const otherFree = otherFreeBed(world, humanId, shelter.id)
        open.set(humanId, { start: world.tick, otherFree })
        m.kinEpisodes++
        if (otherFree) m.kinEpisodesOtherFree++
      }
    } else {
      m.strangerTurnedAway++
    }
  }
}

export function measureDemand(seed: number, ticks: number, preset: PresetId): DemandMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  const world = createWorld({ seed, sim })
  const m: DemandMetrics = {
    seed, ticks, kinTurnedAway: 0, strangerTurnedAway: 0, kinHumansTurnedAway: 0, maxSheltersTick: -1, builtEver: 0,
    fullShelterTicks: 0, shelterTicks: 0, woodRichTicks: 0, woodRichAfterMaxTicks: 0, humanTicksAfterMax: 0,
    meanWood: 0, humanTicks: 0, peakAlive: 0, kinEpisodes: 0, kinEpisodesOtherFree: 0, kinEndedInShelter: 0,
    kinEndedOutdoors: 0, kinEndedDied: 0, kinEndedOther: 0, kinOutdoorsDespiteFree: 0, kinEpisodeTicks: 0,
  }
  const kinHumans = new Set<string>()
  const open = new Map<string, Episode>()
  const wood = { total: 0 }
  for (let i = 0; i < ticks; i++) {
    const { events } = tick(world)
    for (const e of events) if (e.type === 'structure.built') m.builtEver++
    countTurnedAway(world, events, m, kinHumans, open)
    resolveEpisodes(world, open, m)
    if (m.maxSheltersTick < 0 && Object.keys(world.structures).length >= world.config.maxShelters) m.maxSheltersTick = world.tick
    sampleShelters(world, m)
    sampleHumans(world, m, m.maxSheltersTick >= 0, wood)
    m.peakAlive = Math.max(m.peakAlive, Object.keys(world.humans).length)
  }
  m.kinHumansTurnedAway = kinHumans.size
  m.meanWood = wood.total / Math.max(1, m.humanTicks)
  return m
}

describe.runIf(process.env.BALANCE_DEMAND === '1')('shelter upgrade demand (T-045 4a step 0)', () => {
  it('measures demand', { timeout: 24 * 3_600_000 }, async () => {
    const fs = (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs
    const [first, last] = (process.env.BALANCE_SEEDS ?? '0-9').split('-').map(Number)
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results: DemandMetrics[] = []
    const out = process.env.BALANCE_OUT
    for (let seed = first!; seed <= last!; seed++) {
      results.push(measureDemand(seed, ticks, preset))
      if (out) fs.writeFileSync(out, JSON.stringify({ preset, results }, null, 2))
    }
    expect(results.length).toBeGreaterThan(0)
  })
})
