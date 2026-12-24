import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig, type PresetId } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { buildAnchors, restPlan } from '../../src/simulation/ai/targets'
import { birthSystem } from '../../src/simulation/human/birth'
import { lifeSystem } from '../../src/simulation/human/life'
import { applyCommands } from '../../src/simulation/engine/commands'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { traitDriftSystem } from '../../src/simulation/human/traitDrift'
import { actionSystem } from '../../src/simulation/engine/systems/action'
import { animalSystem } from '../../src/simulation/engine/systems/animals'
import { communitySystem } from '../../src/simulation/engine/systems/community'
import { decisionSystem } from '../../src/simulation/engine/systems/decision'
import { memorySystem } from '../../src/simulation/engine/systems/memory'
import { needsSystem } from '../../src/simulation/engine/systems/needs'
import { perceptionSystem } from '../../src/simulation/engine/systems/perception'
import { resourceSystem } from '../../src/simulation/engine/systems/resources'
import { wolfSystem } from '../../src/simulation/engine/systems/wolves'
import type { DeathCause, Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import type { SimConfig } from '../../src/simulation/engine/config'

/**
 * T-043 C4 PR 2 measurement (V2_POPULATION_GENERATIONS.md, M7 smoke and tick time): New Game worlds
 * with wolves on and the same seed with wolves off, run in one process and alternated tick by tick,
 * so both arms see the same machine load (the C0 lesson). Skipped unless `BALANCE_WOLVES=1`:
 *   BALANCE_WOLVES=1 BALANCE_PRESET=normal BALANCE_SEEDS=0-0 BALANCE_OUT=part.json \
 *     npx vitest run --config vitest.balance.config.ts tests/balance/wolves.balance.ts
 * Optional overrides for the wolf-on world, applied after `toSimConfig` and before `createWorld`
 * (unset = no change): `BALANCE_WOLF_COUNT`, `BALANCE_WOLF_DAMAGE` (population.hp.wolfDamage),
 * `BALANCE_WOLF_SATED`, `BALANCE_WOLF_COOLDOWN` (humanCooldownTicks). `BALANCE_REST=0` takes the
 * deer and wolf rest cycle out of both arms (D-113). `BALANCE_SKIP_OFF=1` runs the
 * wolf-on arm only (the off arm is then all zeros and tick-time ratios are meaningless).
 * `BALANCE_TICKS` defaults to 43 200. `BALANCE_FROM` (file paths, one per line) skips the run and
 * writes the summary of those parts.
 *
 * The wolf-on world runs the systems of `tick()` one by one, in the same order, so that
 * `wolfSystem` can be timed alone; the first test proves that gives the same world as `tick()`.
 * Alarm effects are counted from outside, without new code in `src/simulation`: before each tick,
 * for every alarmed tired human, `restPlan` and `buildAnchors` are asked twice, with and without
 * `attackedTick`. After the tick, a rest begun towards a shelter that only the alarmed answer
 * reaches counts as "took a farther shelter"; a build plan (`gather_wood` or `build`) begun when
 * only the alarmed answer wants to build counts as "build plan from the alarm".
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
  /** Milliseconds over the whole run, and human ticks (live humans summed over ticks). */
  ms: number
  humanTicks: number
  /** Deer taken. */
  hunted: number
}

export interface WolfMetrics {
  seed: number
  ticks: number
  on: ArmMetrics & {
    attacks: number
    /** Distinct humans bitten at least once. */
    bitten: number
    wolfSystemMs: number
    farShelterRests: number
    farShelterHumans: number
    alarmBuildPlans: number
    alarmBuildHumans: number
    /** Shelters finished by a human whose alarm build plan began less than `alarmTicks` before. */
    alarmBuilt: number
    builtAll: number
  }
  off: ArmMetrics
}

function seedRange(text: string | undefined): number[] {
  const [first, last] = text ? text.split('-').map(Number) : [0, 4]
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

/** Test-only: apply the `BALANCE_WOLF_*` overrides to a wolf-on config. Unset or non-numeric = unchanged. */
export function applyWolfOverrides(sim: SimConfig, env: Record<string, string | undefined>): void {
  const num = (key: string): number | undefined => {
    const n = env[key] === undefined || env[key] === '' ? Number.NaN : Number(env[key])
    return Number.isFinite(n) ? n : undefined
  }
  const count = num('BALANCE_WOLF_COUNT')
  const damage = num('BALANCE_WOLF_DAMAGE')
  const sated = num('BALANCE_WOLF_SATED')
  const cooldown = num('BALANCE_WOLF_COOLDOWN')
  if (sim.wolves) {
    if (count !== undefined) sim.wolves.count = count
    if (sated !== undefined) sim.wolves.satedTicks = sated
    if (cooldown !== undefined) sim.wolves.humanCooldownTicks = cooldown
  }
  if (damage !== undefined && sim.population) sim.population.hp.wolfDamage = damage
}

function emptyArm(): ArmMetrics {
  return { births: 0, humansEver: 0, deaths: {}, aliveAtEnd: 0, ms: 0, humanTicks: 0, hunted: 0 }
}

/** `tick()` system by system, with `wolfSystem` timed apart. Returns the events and the wolf time. */
export function tickTimed(world: WorldState): { events: SimEvent[]; wolfMs: number } {
  const events: SimEvent[] = []
  applyCommands(world, [], events)
  world.tick += 1
  needsSystem(world, events)
  lifeSystem(world, events)
  const percepts = perceptionSystem(world)
  memorySystem(world, percepts, events)
  communitySystem(world, events)
  decisionSystem(world, percepts)
  actionSystem(world, events)
  birthSystem(world, events)
  resourceSystem(world)
  animalSystem(world)
  const start = performance.now()
  wolfSystem(world, events)
  const wolfMs = performance.now() - start
  traitDriftSystem(world, events)
  return { events, wolfMs }
}

/** What `decide` would see for `human` on the next tick, as far as `restPlan` and `buildAnchors` read it. */
function inputOf(world: WorldState, human: Human, attackedTick: number | undefined): DecisionInput {
  const { id, personality, needs, position, inventory, status, activity, memory } = human
  const input: DecisionInput = {
    self: { id, personality, needs, position, inventory, status, activity },
    percepts: { tiles: [], food: [], shelters: [], humans: [] },
    memory,
    config: world.config,
    tick: world.tick + 1,
    rng: createRng(1),
  }
  if (attackedTick !== undefined) input.attackedTick = attackedTick
  return input
}

interface Counterfactual {
  /** Shelter id the alarmed rest plan picks when the calm one rests outdoors. */
  farShelter: string | null
  /** Only the alarmed answer wants to build. */
  buildFromAlarm: boolean
}

/** For each alarmed, tired human: how the alarm changes the rest and build answers. */
function counterfactuals(world: WorldState): Map<string, Counterfactual> {
  const out = new Map<string, Counterfactual>()
  const wolves = world.config.wolves
  if (!wolves) return out
  for (const human of Object.values(world.humans)) {
    const attacked = human.life?.lastAttackedTick
    if (attacked === undefined || world.tick + 1 - attacked >= wolves.alarmTicks) continue
    if (human.needs.energy >= world.config.ai.buildBelowEnergy) continue
    const alarmed = inputOf(world, human, attacked)
    const calm = inputOf(world, human, undefined)
    const restAlarmed = restPlan(alarmed).id
    const farShelter = restAlarmed !== null && restPlan(calm).id === null ? restAlarmed : null
    const buildFromAlarm = buildAnchors(alarmed) !== null && buildAnchors(calm) === null
    out.set(human.id, { farShelter, buildFromAlarm })
  }
  return out
}

function countEvents(arm: ArmMetrics, events: readonly SimEvent[]): void {
  for (const event of events) {
    if (event.type === 'human.died') arm.deaths[event.data.cause] = (arm.deaths[event.data.cause] ?? 0) + 1
    else if (event.type === 'human.born') arm.births++
    else if (event.type === 'human.hunted') arm.hunted++
  }
}

interface AlarmTrack {
  farHumans: Set<string>
  buildHumans: Set<string>
  /** Human id to the tick its last alarm build plan began. */
  planTick: Map<string, number>
}

function countAlarm(world: WorldState, before: Map<string, Counterfactual>, on: WolfMetrics['on'], track: AlarmTrack): void {
  for (const [id, effect] of before) {
    const human = world.humans[id]
    if (human?.activity.startedTick !== world.tick) continue
    const { kind, targetId } = human.activity
    if (kind === 'rest' && targetId !== null && targetId === effect.farShelter) {
      on.farShelterRests++
      track.farHumans.add(id)
    }
    if ((kind === 'gather_wood' || kind === 'build') && effect.buildFromAlarm) {
      on.alarmBuildPlans++
      track.buildHumans.add(id)
      track.planTick.set(id, world.tick)
    }
  }
}

function countWolfEvents(world: WorldState, events: readonly SimEvent[], on: WolfMetrics['on'], bitten: Set<string>, track: AlarmTrack): void {
  const alarmTicks = world.config.wolves!.alarmTicks
  for (const event of events) {
    if (event.type === 'human.attacked') {
      on.attacks++
      bitten.add(event.actors[0]!)
    } else if (event.type === 'structure.built') {
      on.builtAll++
      const planned = track.planTick.get(event.actors[0]!)
      if (planned !== undefined && world.tick - planned < alarmTicks) on.alarmBuilt++
    }
  }
}

function addIds(world: WorldState, ids: Set<string>): void {
  for (const id of Object.keys(world.humans)) ids.add(id)
}

export function measure(seed: number, ticks: number, preset: PresetId, skipOff = false): WolfMetrics {
  const sim = toSimConfig(normalizeOptions({ seed, ...PRESETS[preset] }))
  if (process.env.BALANCE_REST === '0') {
    delete sim.animals.rest
    delete sim.wolves?.rest
  }
  const offSim = structuredClone(sim)
  delete offSim.wolves
  applyWolfOverrides(sim, process.env)
  const onWorld = createWorld({ seed, sim })
  const offWorld = createWorld({ seed, sim: offSim })
  const on: WolfMetrics['on'] = {
    ...emptyArm(), attacks: 0, bitten: 0, wolfSystemMs: 0, farShelterRests: 0, farShelterHumans: 0,
    alarmBuildPlans: 0, alarmBuildHumans: 0, alarmBuilt: 0, builtAll: 0,
  }
  const off = emptyArm()
  const idsOn = new Set<string>()
  const idsOff = new Set<string>()
  const bitten = new Set<string>()
  const track: AlarmTrack = { farHumans: new Set(), buildHumans: new Set(), planTick: new Map() }
  for (let i = 0; i < ticks; i++) {
    addIds(onWorld, idsOn)
    if (!skipOff) addIds(offWorld, idsOff)
    const before = counterfactuals(onWorld)
    // Alternate which arm goes first, so neither always runs on a warmer cache.
    const order = i % 2 === 0 ? (['on', 'off'] as const) : (['off', 'on'] as const)
    for (const arm of order) {
      if (arm === 'off' && skipOff) continue
      if (arm === 'on') {
        on.humanTicks += Object.keys(onWorld.humans).length
        const start = performance.now()
        const { events, wolfMs } = tickTimed(onWorld)
        on.ms += performance.now() - start
        on.wolfSystemMs += wolfMs
        countEvents(on, events)
        countWolfEvents(onWorld, events, on, bitten, track)
        countAlarm(onWorld, before, on, track)
      } else {
        off.humanTicks += Object.keys(offWorld.humans).length
        const start = performance.now()
        const { events } = tickTimed(offWorld)
        off.ms += performance.now() - start
        countEvents(off, events)
      }
    }
  }
  addIds(onWorld, idsOn)
  if (!skipOff) addIds(offWorld, idsOff)
  on.humansEver = idsOn.size
  off.humansEver = idsOff.size
  on.aliveAtEnd = Object.keys(onWorld.humans).length
  off.aliveAtEnd = skipOff ? 0 : Object.keys(offWorld.humans).length
  on.bitten = bitten.size
  on.farShelterHumans = track.farHumans.size
  on.alarmBuildHumans = track.buildHumans.size
  return { seed, ticks, on, off }
}

/** Totals over seeds and the M7 smoke checks. */
export function summarizeWolves(results: WolfMetrics[]) {
  const sum = (pick: (r: WolfMetrics) => number) => results.reduce((a, r) => a + pick(r), 0)
  const deaths = (arm: 'on' | 'off', cause: DeathCause) => sum((r) => r[arm].deaths[cause] ?? 0)
  const allDeaths = (arm: 'on' | 'off') => sum((r) => Object.values(r[arm].deaths).reduce((a, n) => a + (n ?? 0), 0))
  const perHumanUs = (arm: 'on' | 'off') => (1000 * sum((r) => r[arm].ms)) / Math.max(1, sum((r) => r[arm].humanTicks))
  return {
    seeds: results.length,
    attacks: sum((r) => r.on.attacks),
    attacksPerSeed: results.map((r) => r.on.attacks),
    seedsWithAttack: results.filter((r) => r.on.attacks > 0).length,
    humansBitten: sum((r) => r.on.bitten),
    deathsOn: Object.fromEntries((['old_age', 'hunger', 'thirst', 'wolf', 'removed'] as const).map((c) => [c, deaths('on', c)])),
    deathsOff: Object.fromEntries((['old_age', 'hunger', 'thirst', 'wolf', 'removed'] as const).map((c) => [c, deaths('off', c)])),
    wolfShareOfDeaths: deaths('on', 'wolf') / Math.max(1, allDeaths('on')),
    huntedOn: sum((r) => r.on.hunted ?? 0),
    birthsOn: sum((r) => r.on.births),
    birthsOff: sum((r) => r.off.births),
    humansEverOn: sum((r) => r.on.humansEver),
    humansEverOff: sum((r) => r.off.humansEver),
    aliveAtEndOn: sum((r) => r.on.aliveAtEnd),
    aliveAtEndOff: sum((r) => r.off.aliveAtEnd),
    farShelterRests: sum((r) => r.on.farShelterRests),
    farShelterHumans: sum((r) => r.on.farShelterHumans),
    alarmBuildPlans: sum((r) => r.on.alarmBuildPlans),
    alarmBuildHumans: sum((r) => r.on.alarmBuildHumans),
    alarmBuilt: sum((r) => r.on.alarmBuilt),
    builtAll: sum((r) => r.on.builtAll),
    tickUsPerHumanOn: perHumanUs('on'),
    tickUsPerHumanOff: perHumanUs('off'),
    tickPerHumanRatio: perHumanUs('on') / Math.max(1e-9, perHumanUs('off')),
    wolfSystemShare: sum((r) => r.on.wolfSystemMs) / Math.max(1e-9, sum((r) => r.on.ms)),
  }
}

describe.runIf(process.env.BALANCE_WOLVES === '1')('wolf measurement harness (T-043 C4)', () => {
  it('tickTimed gives the same world as tick()', { timeout: 180_000 }, async () => {
    const { tick } = await import('../../src/simulation/engine/tick')
    const sim = toSimConfig(normalizeOptions({ seed: 2 }))
    const a = createWorld({ seed: 2, sim })
    const b = createWorld({ seed: 2, sim })
    for (let i = 0; i < 300; i++) {
      expect(tickTimed(a).events).toEqual(tick(b).events)
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
})

describe.runIf(process.env.BALANCE_WOLVES === '1')('wolves (T-043 C4)', () => {
  it('measures wolves on against off', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const from = process.env.BALANCE_FROM
    const preset = (process.env.BALANCE_PRESET ?? 'normal') as PresetId
    const ticks = Number(process.env.BALANCE_TICKS) || 43_200
    const results: WolfMetrics[] = from
      ? from
          .split('\n')
          .flatMap((file) => (JSON.parse(fs.readFileSync(file, 'utf8')) as { results: WolfMetrics[] }).results)
          .sort((a, b) => a.seed - b.seed)
      : seedRange(process.env.BALANCE_SEEDS).map((seed) => measure(seed, ticks, preset, process.env.BALANCE_SKIP_OFF === '1'))
    const text = JSON.stringify({ preset, summary: summarizeWolves(results), results }, null, 2)
    const out = process.env.BALANCE_OUT
    if (out) fs.writeFileSync(out, text)
    expect(results.length).toBeGreaterThan(0)
  })
})
