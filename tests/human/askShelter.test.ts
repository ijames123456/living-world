import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import { askTargets } from '../../src/simulation/ai/askShelter'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { continueSocialize } from '../../src/simulation/ai/social'
import { decideByUtility } from '../../src/simulation/ai/utility'
import { DEFAULT_CONFIG, SHELTER_ACCESS_CONFIG } from '../../src/simulation/engine/config'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'

// SHELTER_ACCESS.md 9.5: a tired human with no usable shelter in reach asks a host in view.

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }
const HERE: TilePos = { x: 5, y: 50 }

/** Known grass in rows 40 to 60, columns 0 to 40, and one barred shelter, `shelter-1`, nearby. */
function field(): Memory {
  const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
  const memory = createMemory(size.width * size.height)
  for (let y = 40; y <= 60; y++) {
    for (let x = 0; x <= 40; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
  }
  memory.places['shelter-1'] = { kind: 'shelter', pos: { x: 12, y: 50 }, size: 3, lastSeenTick: 0 }
  return memory
}

const seen = (id: string, pos: TilePos, activity = 'idle', targetId: string | null = null) => ({ id, pos, activity, targetId }) as never

interface Options {
  humans?: ReturnType<typeof seen>[]
  hosts?: Record<string, string[]>
  barred?: string[]
  energy?: number
  tick?: number
}

function input(memory: Memory, options: Options = {}): DecisionInput {
  const { humans = [], hosts = { 'shelter-1': ['human-2'] }, barred = ['shelter-1'], energy = 50, tick = 5000 } = options
  return {
    self: {
      id: 'human-1',
      personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { ...FULL, energy },
      position: { ...HERE },
      inventory: { food: 0, wood: 0 },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], shelters: [], humans },
    memory,
    config: { ...DEFAULT_CONFIG, shelterAccess: structuredClone(SHELTER_ACCESS_CONFIG) },
    tick,
    rng: createRng(1),
    barredShelters: new Set(barred),
    shelterHosts: new Map(Object.entries(hosts).map(([id, list]) => [id, new Set(list)])),
  }
}

const HOST = seen('human-2', { x: 8, y: 50 })

describe('askTargets', () => {
  it('asks the host in view when the only shelter in reach bars it', () => {
    const [target, ...rest] = askTargets(input(field(), { humans: [HOST] }))
    expect(rest).toHaveLength(0)
    expect(target).toMatchObject({ id: 'human-2', shelterId: 'shelter-1', affinity: 0 })
    expect(target!.path.length).toBeGreaterThan(0)
  })

  it('asks a kin of the builder when the builder is out of view', () => {
    const targets = askTargets(input(field(), { humans: [seen('human-3', { x: 8, y: 52 })], hosts: { 'shelter-1': ['human-2', 'human-3'] } }))
    expect(targets.map((t) => t.id)).toEqual(['human-3'])
  })

  it('offers nothing with the feature off, or for a human who is not a host', () => {
    const off = input(field(), { humans: [HOST] })
    delete off.shelterHosts
    expect(askTargets(off)).toEqual([])
    expect(askTargets(input(field(), { humans: [seen('human-9', { x: 8, y: 50 })] }))).toEqual([])
  })

  it('offers nothing when energy is above buildBelowEnergy', () => {
    const energy = DEFAULT_CONFIG.ai.buildBelowEnergy
    expect(askTargets(input(field(), { humans: [HOST], energy }))).toEqual([])
    expect(askTargets(input(field(), { humans: [HOST], energy: energy - 1 }))).toHaveLength(1)
  })

  it('offers nothing when a usable shelter is in reach', () => {
    const memory = field()
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 20, y: 50 }, size: 3, lastSeenTick: 0 }
    expect(askTargets(input(memory, { humans: [HOST] }))).toEqual([])
  })

  it('offers nothing when the only shelter is barred but out of reach, or none is known', () => {
    const far = field()
    far.places['shelter-1'] = { kind: 'shelter', pos: { x: 38, y: 50 }, size: 3, lastSeenTick: 0 }
    expect(askTargets(input(far, { humans: [HOST] }))).toEqual([])
    const none = field()
    delete none.places['shelter-1']
    expect(askTargets(input(none, { humans: [HOST] }))).toEqual([])
  })

  it('does not ask about a shelter it was refused for within the cooldown, and asks again after', () => {
    const memory = field()
    memory.places['shelter-1']!.refusedTick = 4000
    const { refusalCooldownTicks } = SHELTER_ACCESS_CONFIG
    expect(askTargets(input(memory, { humans: [HOST], tick: 4000 + refusalCooldownTicks - 1 }))).toEqual([])
    expect(askTargets(input(memory, { humans: [HOST], tick: 4000 + refusalCooldownTicks }))).toHaveLength(1)
  })

  it('skips a host that is busy, a host it talked to lately, and a host it dislikes', () => {
    expect(askTargets(input(field(), { humans: [seen('human-2', { x: 8, y: 50 }, 'converse', 'human-3')] }))).toEqual([])
    const lately = field()
    lately.humans['human-2'] = { lastSeenTick: 0, lastSeenPos: { x: 0, y: 0 }, affinity: 0, familiarity: 0, lastInteractionTick: 5000 - 10 }
    expect(askTargets(input(lately, { humans: [HOST] }))).toEqual([])
    const enemy = field()
    enemy.humans['human-2'] = { lastSeenTick: 0, lastSeenPos: { x: 0, y: 0 }, affinity: -1, familiarity: 0, lastInteractionTick: null }
    expect(askTargets(input(enemy, { humans: [HOST] }))).toEqual([])
    enemy.humans['human-2']!.affinity = 0
    expect(askTargets(input(enemy, { humans: [HOST] }))).toHaveLength(1)
  })

  it('serves a host of two shelters once, for the nearer shelter, ties to the smaller id', () => {
    const memory = field()
    memory.places['shelter-2'] = { kind: 'shelter', pos: { x: 12, y: 54 }, size: 3, lastSeenTick: 0 }
    const hosts = { 'shelter-1': ['human-2'], 'shelter-2': ['human-2'] }
    const barred = ['shelter-1', 'shelter-2']
    const targets = askTargets(input(memory, { humans: [HOST], hosts, barred }))
    expect(targets).toHaveLength(1)
    expect(targets[0]!.shelterId).toBe('shelter-1')
  })
})

describe('considerAsk through decideByUtility', () => {
  it('starts a socialize that carries the shelter, and prefers it to building', () => {
    const memory = field()
    // Known water and food, so that exploring has no pull (it adds 0.3 for an unknown need).
    memory.tiles[toIndex({ width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }, { x: 3, y: 50 })] = 'water'
    memory.places['food-1'] = { kind: 'food', pos: { x: 4, y: 52 }, lastSeenTick: 0, lastKnownAmount: 5 }
    const decided = decideByUtility(input(memory, { humans: [HOST] }))
    expect(decided).toMatchObject({ kind: 'socialize', targetId: 'human-2', seeking: true, askShelterId: 'shelter-1' })
  })

  it('offers no request with the feature off', () => {
    const off = input(field(), { humans: [HOST] })
    delete off.shelterHosts
    const decided = decideByUtility(off)
    expect(decided?.askShelterId).toBeUndefined()
  })
})

describe('continueSocialize', () => {
  it('keeps the request when it finds a new route', () => {
    const made = input(field(), { humans: [seen('human-2', { x: 10, y: 50 })] })
    made.self = {
      ...made.self,
      activity: { ...idle(0), kind: 'socialize', targetId: 'human-2', seeking: true, target: { x: 6, y: 50 }, path: [{ x: 6, y: 50 }], askShelterId: 'shelter-1' },
    }
    const next = continueSocialize(made)
    expect(next).not.toBeNull()
    expect(next).toMatchObject({ kind: 'socialize', targetId: 'human-2', askShelterId: 'shelter-1' })
  })
})
