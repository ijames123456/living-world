import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { decideByUtility } from '../../src/simulation/ai/utility'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import type { Needs } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'

const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
const traits = { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 }

/** Known grass along row 100 from x = 0 to x = `length`, with water just past its end. */
function corridor(length: number): Memory {
  const memory = createMemory(size.width * size.height)
  for (let x = 0; x <= length; x++) memory.tiles[toIndex(size, { x, y: 100 })] = 'grass'
  memory.tiles[toIndex(size, { x: length + 1, y: 100 })] = 'water'
  return memory
}

function input(memory: Memory, needs: Partial<Needs>): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: traits,
      needs: { hunger: 100, thirst: 100, energy: 100, social: 100, ...needs },
      position: { x: 0, y: 100 },
      inventory: { food: 0, wood: 0 },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], trees: [], shelters: [], humans: [] },
    memory,
    config: DEFAULT_CONFIG,
    tick: 1000,
    rng: createRng(1),
  }
}

// Searching near home until water is reachable is covered by the water discovery
// cases in exploration.test.ts.
describe('planning ahead on a large map', () => {
  it('leaves for far water while there is still time to arrive', () => {
    // 200 tiles take 100 ticks, 150 with the margin for detours; at thirst 34 it
    // turns critical in about 135 ticks.
    const choice = decideByUtility(input(corridor(200), { thirst: 34 }))
    expect(choice?.kind).toBe('drink')
  })

  it('does not leave for far water while thirst is high', () => {
    const choice = decideByUtility(input(corridor(200), { thirst: 95 }))
    expect(choice?.kind).not.toBe('drink')
  })

  it('drinks before a long rest that would outlast its thirst', () => {
    // Resting outside from 30 to 95 energy takes several hundred ticks.
    const choice = decideByUtility(input(corridor(40), { thirst: 60, energy: 30 }))
    expect(choice?.kind).toBe('drink')
  })
})
