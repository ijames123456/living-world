import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { buildAnchors, buildPlan, knowsUsableShelter, restPlan } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'

// SHELTER_ACCESS.md 8.4: a human does not rest in, or wait for, a shelter whose owner and kin bar it.

const FULL = { hunger: 100, thirst: 100, energy: 100, social: 100 }
const HERE = { x: 5, y: 50 }
const BIRTHPLACE = { x: 30, y: 45 }

/** Known grass in rows 40 to 60, columns 0 to 40, and no shelter. */
function field(): Memory {
  const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
  const memory = createMemory(size.width * size.height)
  for (let y = 40; y <= 60; y++) {
    for (let x = 0; x <= 40; x++) memory.tiles[toIndex(size, { x, y })] = 'grass'
  }
  memory.origin = { ...BIRTHPLACE }
  return memory
}

function addShelter(memory: Memory, id: string, pos: { x: number; y: number }, fullSeenTick?: number): void {
  memory.places[id] = { kind: 'shelter', pos, size: 3, lastSeenTick: 0, ...(fullSeenTick === undefined ? {} : { fullSeenTick }) }
}

function input(memory: Memory, barred?: string[], wood = 0): DecisionInput {
  const made: DecisionInput = {
    self: {
      id: 'human-1',
      personality: { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 },
      needs: { ...FULL, energy: 50 },
      position: { ...HERE },
      inventory: { food: 0, wood },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], shelters: [], humans: [] },
    memory,
    config: DEFAULT_CONFIG,
    tick: 100,
    rng: createRng(1),
  }
  if (barred !== undefined) made.barredShelters = new Set(barred)
  return made
}

describe('restPlan with barred shelters', () => {
  it('skips a barred shelter and picks the next one, even a farther one', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    addShelter(memory, 'shelter-2', { x: 20, y: 50 })
    expect(restPlan(input(memory)).id).toBe('shelter-1')
    expect(restPlan(input(memory, [])).id).toBe('shelter-1')
    expect(restPlan(input(memory, ['shelter-1'])).id).toBe('shelter-2')
  })

  it('rests on the spot when every known shelter is barred', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    const plan = restPlan(input(memory, ['shelter-1']))
    expect(plan.id).toBeNull()
    expect(plan.path).toEqual([HERE])
  })

  it('knows a usable shelter only when one is not barred', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    expect(knowsUsableShelter(input(memory))).toBe(true)
    expect(knowsUsableShelter(input(memory, ['shelter-1']))).toBe(false)
    expect(knowsUsableShelter(input(field(), []))).toBe(false)
  })
})

describe('buildAnchors with barred shelters', () => {
  it('builds beside the birthplace when the only shelter it knows bars it', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    expect(buildAnchors(input(memory))).toBeNull()
    expect(buildAnchors(input(memory, ['shelter-1']))).toEqual([BIRTHPLACE])
  })

  it('anchors only beside the usable shelter that is believed full', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    addShelter(memory, 'shelter-2', { x: 20, y: 50 }, 90)
    const anchors = buildAnchors(input(memory, ['shelter-1']))
    expect(anchors).toEqual([{ x: 21, y: 51 }])
    // With nothing barred, the near shelter is not believed full, so it does not build.
    expect(buildAnchors(input(memory))).toBeNull()
  })

  it('does not build at maxShelters, whoever may use them', () => {
    const memory = field()
    const ids: string[] = []
    for (let i = 1; i <= DEFAULT_CONFIG.maxShelters; i++) {
      ids.push(`shelter-${i}`)
      addShelter(memory, `shelter-${i}`, { x: 3 * i, y: 45 })
    }
    expect(buildAnchors(input(memory, ids))).toBeNull()
  })

  it('plans a site beside its birthplace, not the barred shelter, when it has wood', () => {
    const memory = field()
    addShelter(memory, 'shelter-1', { x: 8, y: 50 })
    const wood = DEFAULT_CONFIG.actions.buildWoodCost
    const plan = buildPlan(input(memory, ['shelter-1'], wood), [BIRTHPLACE])
    expect(plan?.kind).toBe('build')
    expect(Math.abs(plan!.target!.x - BIRTHPLACE.x)).toBeLessThanOrEqual(DEFAULT_CONFIG.ai.buildSiteRadius + DEFAULT_CONFIG.shelterSize)
  })
})
