import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { alarmed, buildAnchors, buildPlan, restPlan, shelterRoute } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG, validateConfig, WOLF_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'

// T-043 C4a (A7): a tired human whose known shelters are all out of reach builds beside its
// birthplace, else where it stands (D-066).

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }
const HERE = { x: 5, y: 50 }
/** Never seen, so no route leads there. */
const FAR = { x: 200, y: 200 }
/** A birthplace inside the known field. */
const BIRTHPLACE = { x: 30, y: 45 }

const FLAG_ON: SimConfig = { ...DEFAULT_CONFIG, ai: { ...DEFAULT_CONFIG.ai, buildWithoutReachableShelter: true } }

/** Known grass in rows 40 to 60, columns 0 to 40, and no shelter. */
function field(): Memory {
  const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
  const memory = createMemory(size.width * size.height)
  for (let y = 40; y <= 60; y++) {
    for (let x = 0; x <= 40; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
  }
  return memory
}

function addShelter(memory: Memory, id: string, pos: { x: number; y: number }, fullSeenTick?: number): void {
  memory.places[id] = { kind: 'shelter', pos, size: 3, lastSeenTick: 0, ...(fullSeenTick === undefined ? {} : { fullSeenTick }) }
}

function input(memory: Memory, config: SimConfig, energy = 50, wood = 0): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { ...FULL, energy },
      position: { ...HERE },
      inventory: { food: 0, wood },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], shelters: [], humans: [] },
    memory,
    config,
    tick: 100,
    rng: createRng(1),
  }
}

/** A New Game config with the flag turned on (`toSimConfig` leaves it off until C4 PR 2). */
function newGameWithFlag(seed: number): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed }))
  // The C4a flag alone, without wolves (T-043 C4).
  delete sim.wolves
  sim.ai.buildWithoutReachableShelter = true
  return sim
}

/** A New Game world with the flag on after `ticks` ticks. */
function newGameRun(seed: number, ticks: number): string {
  const sim = newGameWithFlag(seed)
  const world = createWorld({ seed, sim })
  for (let i = 0; i < ticks; i++) tick(world)
  return JSON.stringify(world)
}

describe('building with no reachable shelter (T-043 C4a, A7)', () => {
  it('flag off: a human whose only shelter is far and not believed full does not build', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    expect(buildAnchors(input(memory, DEFAULT_CONFIG))).toBeNull()
  })

  it('flag off: a human whose only shelter is far and believed full does not build', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR, 90)
    expect(buildAnchors(input(memory, DEFAULT_CONFIG))).toBeNull()
  })

  it('flag on: a far shelter not believed full makes the human build beside its birthplace', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    memory.origin = { ...BIRTHPLACE }
    expect(buildAnchors(input(memory, FLAG_ON))).toEqual([BIRTHPLACE])
    // A human with no birthplace on record builds where it stands.
    delete memory.origin
    expect(buildAnchors(input(memory, FLAG_ON))).toEqual([HERE])
  })

  it('flag on: a far shelter believed full makes the human build beside its birthplace', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR, 90)
    memory.origin = { ...BIRTHPLACE }
    expect(buildAnchors(input(memory, FLAG_ON))).toEqual([BIRTHPLACE])
    delete memory.origin
    expect(buildAnchors(input(memory, FLAG_ON))).toEqual([HERE])
  })

  it('flag off: a birthplace on record changes nothing', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR, 90)
    memory.origin = { ...BIRTHPLACE }
    expect(buildAnchors(input(memory, DEFAULT_CONFIG))).toBeNull()
  })

  it('flag on: a near shelter with room still stops the wish to build', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    addShelter(memory, 'shelter-2', { x: 10, y: 48 })
    expect(buildAnchors(input(memory, FLAG_ON))).toBeNull()
    // A near full one is built beside, as with the flag off.
    memory.places['shelter-2']!.fullSeenTick = 90
    expect(buildAnchors(input(memory, FLAG_ON))).toEqual([{ x: 11, y: 49 }])
    expect(buildAnchors(input(memory, DEFAULT_CONFIG))).toEqual([{ x: 11, y: 49 }])
  })

  it('flag on: still only when tired and not after a recent failed build', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    expect(buildAnchors(input(memory, FLAG_ON, DEFAULT_CONFIG.ai.buildBelowEnergy))).toBeNull()
    memory.buildFailedTick = 95
    expect(buildAnchors(input(memory, FLAG_ON))).toBeNull()
  })

  it('flag on: a human that knows maxShelters shelters does not build', () => {
    const memory = field()
    for (let i = 1; i <= DEFAULT_CONFIG.maxShelters; i++) addShelter(memory, `shelter-${i}`, { x: FAR.x + 4 * i, y: FAR.y })
    expect(buildAnchors(input(memory, FLAG_ON))).toBeNull()
  })

  it('flag on: the plan builds near the birthplace, or near where it stands without one', () => {
    const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    const wood = DEFAULT_CONFIG.actions.buildWoodCost
    const here = buildPlan(input(memory, FLAG_ON, 50, wood), buildAnchors(input(memory, FLAG_ON))!)!
    expect(here.kind).toBe('build')
    expect(distance(here.target!, HERE)).toBeLessThanOrEqual(DEFAULT_CONFIG.ai.buildSiteRadius + 1)
    memory.origin = { ...BIRTHPLACE }
    const home = buildPlan(input(memory, FLAG_ON, 50, wood), buildAnchors(input(memory, FLAG_ON))!)!
    expect(home.kind).toBe('build')
    expect(distance(home.target!, BIRTHPLACE)).toBeLessThanOrEqual(DEFAULT_CONFIG.ai.buildSiteRadius + 1)
  })

  it('rejects a flag that is not a boolean', () => {
    const bad = structuredClone(DEFAULT_CONFIG) as unknown as { ai: Record<string, unknown> }
    bad.ai.buildWithoutReachableShelter = 'yes'
    expect(() => validateConfig(bad as unknown as SimConfig)).toThrow(/ai.buildWithoutReachableShelter/)
  })

  it('a New Game world never holds more than maxShelters shelters', { timeout: 120_000 }, () => {
    const sim = newGameWithFlag(3)
    sim.maxShelters = 2
    const world = createWorld({ seed: 3, sim })
    for (let i = 0; i < 4000; i++) {
      tick(world)
      expect(Object.keys(world.structures).length).toBeLessThanOrEqual(2)
    }
  })

  it('the same seed gives the same New Game world with the flag on', { timeout: 120_000 }, () => {
    expect(newGameRun(5, 1500)).toBe(newGameRun(5, 1500))
  })
})

// T-043 C4 PR 2: a human bitten by a wolf less than `wolves.alarmTicks` ago walks up to
// `maxShelterSteps * alarmShelterStepsFactor` to a shelter, and builds when none is in reach, with
// the C4a flag off. Read from `life.lastAttackedTick` through `DecisionInput.attackedTick`.
describe('alarm after a wolf bite (T-043 C4)', () => {
  const WOLVES: SimConfig = { ...DEFAULT_CONFIG, wolves: { ...WOLF_CONFIG } }
  /** 29 steps from HERE: beyond `maxShelterSteps` (25), within twice it (50). */
  const MIDDLE = { x: 34, y: 49 }
  const TICK = 100

  function bitten(memory: Memory, config: SimConfig, attackedTick: number | undefined): DecisionInput {
    const base = input(memory, config)
    return attackedTick === undefined ? base : { ...base, attackedTick }
  }

  it('is alarmed for alarmTicks after the bite, not at exactly alarmTicks, and only with wolves on', () => {
    const memory = field()
    expect(alarmed(bitten(memory, WOLVES, TICK - 1439))).toBe(true)
    expect(alarmed(bitten(memory, WOLVES, TICK))).toBe(true)
    expect(alarmed(bitten(memory, WOLVES, TICK - 1440))).toBe(false)
    expect(alarmed(bitten(memory, WOLVES, undefined))).toBe(false)
    expect(alarmed(bitten(memory, DEFAULT_CONFIG, TICK))).toBe(false)
  })

  it('alarmed: a shelter 26 to 50 steps away is used to rest in, and stops the wish to build', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    const rest = restPlan(bitten(memory, WOLVES, TICK - 1439))
    expect(rest.id).toBe('shelter-1')
    expect(rest.path.length - 1).toBeGreaterThan(DEFAULT_CONFIG.ai.maxShelterSteps)
    expect(rest.path.length - 1).toBeLessThanOrEqual(2 * DEFAULT_CONFIG.ai.maxShelterSteps)
    expect(buildAnchors(bitten(memory, WOLVES, TICK - 1439))).toBeNull()
    // Believed full, it is built beside, as a near full shelter always is.
    memory.places['shelter-1']!.fullSeenTick = 90
    expect(buildAnchors(bitten(memory, WOLVES, TICK - 1439))).toEqual([{ x: 35, y: 50 }])
  })

  it('not alarmed (exactly alarmTicks, never bitten, wolves off): the same shelter is out of reach', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    for (const calm of [bitten(memory, WOLVES, TICK - 1440), bitten(memory, WOLVES, undefined), bitten(memory, DEFAULT_CONFIG, TICK)]) {
      expect(restPlan(calm)).toEqual({ path: [HERE], id: null })
      expect(buildAnchors(calm)).toBeNull()
    }
  })

  it('alarmed with no shelter in reach: builds beside its birthplace with the C4a flag off', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', FAR)
    memory.origin = { ...BIRTHPLACE }
    expect(buildAnchors(bitten(memory, WOLVES, TICK - 1439))).toEqual([BIRTHPLACE])
    expect(buildAnchors(bitten(memory, WOLVES, TICK - 1440))).toBeNull()
    expect(buildAnchors(bitten(memory, WOLVES, undefined))).toBeNull()
  })

  it('alarmed: maxShelters known shelters still stop building', () => {
    const memory = field()
    for (let i = 1; i <= DEFAULT_CONFIG.maxShelters; i++) addShelter(memory, `shelter-${i}`, { x: FAR.x + 4 * i, y: FAR.y })
    expect(buildAnchors(bitten(memory, WOLVES, TICK))).toBeNull()
  })
})

// D-088: `ai.restShelterSteps` widens only the walk to rest. The wish to build keeps `maxShelterSteps`.
describe('rest reach apart from build reach (D-088)', () => {
  /** 29 steps from HERE: beyond `maxShelterSteps` (25), within `restShelterSteps` (50). */
  const MIDDLE = { x: 34, y: 49 }
  const WIDE: SimConfig = { ...DEFAULT_CONFIG, ai: { ...DEFAULT_CONFIG.ai, restShelterSteps: 50 } }

  it('absent: a shelter 29 steps away is out of reach, as before', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    expect(restPlan(input(memory, DEFAULT_CONFIG))).toEqual({ path: [HERE], id: null })
  })

  it('set: a tired human rests in a shelter 26 to 50 steps away', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    const rest = restPlan(input(memory, WIDE))
    expect(rest.id).toBe('shelter-1')
    expect(rest.path.length - 1).toBeGreaterThan(DEFAULT_CONFIG.ai.maxShelterSteps)
    expect(rest.path.length - 1).toBeLessThanOrEqual(50)
  })

  it('set: the build reach stays 25, so the same shelter does not count as near for building', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    memory.places['shelter-1']!.fullSeenTick = 90
    // At build reach 50 the shelter would be near and believed full, so its centre would be an anchor.
    expect(buildAnchors(input(memory, WIDE))).toBeNull()
    expect(buildAnchors(input(memory, DEFAULT_CONFIG))).toBeNull()
  })

  it('a bed request keeps the build reach: `shelterRoute` without `steps` ignores the rest reach', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', MIDDLE)
    const place = memory.places['shelter-1']!
    expect(shelterRoute(input(memory, WIDE), place)).toBeNull()
    expect(shelterRoute(input(memory, WIDE), place, 50)).not.toBeNull()
  })

  it('validateConfig: restShelterSteps is absent or an integer of at least 1', () => {
    expect(() => validateConfig(WIDE)).not.toThrow()
    expect(() => validateConfig(DEFAULT_CONFIG)).not.toThrow()
    for (const bad of [0, -5, 2.5, Number.NaN]) {
      const config: SimConfig = { ...DEFAULT_CONFIG, ai: { ...DEFAULT_CONFIG.ai, restShelterSteps: bad } }
      expect(() => validateConfig(config)).toThrow(/restShelterSteps/)
    }
  })
})
