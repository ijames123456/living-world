import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { chooseExplorePath } from '../../src/simulation/ai/explore'
import { explorePlan } from '../../src/simulation/ai/targets'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import type { Traits } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type HeardFact, type Memory } from '../../src/simulation/memory/memory'

const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
const traits: Traits = { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 }
const ROW = 100
const START: TilePos = { x: 30, y: ROW }

/** Walled corridor x 10..50 on one row: its two ends are the only frontiers, equally far. */
function corridor({ water = false } = {}): Memory {
  const memory = createMemory(size.width * size.height)
  for (let x = 10; x <= 50; x++) {
    memory.tiles[toIndex(size, { x, y: ROW })] = 'grass'
    memory.tiles[toIndex(size, { x, y: ROW - 1 })] = water && x === 30 ? 'water' : 'rock'
    memory.tiles[toIndex(size, { x, y: ROW + 1 })] = 'rock'
  }
  return memory
}

const fact = (kind: HeardFact['kind'], pos: TilePos, confidence = 0.9): HeardFact => ({
  kind,
  pos,
  fromId: 'human-2',
  heardTick: 1000,
  seenTick: 1000,
  confidence,
})

function input(memory: Memory, config: SimConfig = DEFAULT_CONFIG): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: traits,
      needs: { hunger: 100, thirst: 100, energy: 100, social: 100 },
      position: START,
      inventory: { food: 0, wood: 0 },
      status: { critical: [], speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], trees: [], shelters: [], humans: [] },
    memory,
    config,
    tick: 1000,
    rng: createRng(1),
  }
}

const end = (path: TilePos[] | null) => path?.[path.length - 1]
const waterFact = (pos: TilePos) => ({ 'water:x': fact('water', pos) })

describe('explore lure (V2)', () => {
  const explore = (lure: { pos: TilePos; confidence: number } | null) =>
    chooseExplorePath(size, corridor(), START, traits, createRng(1), DEFAULT_CONFIG, { lure })

  it('pulls the chosen frontier toward the lure', () => {
    expect(end(explore({ pos: { x: 0, y: ROW }, confidence: 0.9 }))).toEqual({ x: 10, y: ROW })
    expect(end(explore({ pos: { x: 60, y: ROW }, confidence: 0.9 }))).toEqual({ x: 50, y: ROW })
  })

  it('changes nothing without a lure', () => {
    const plain = chooseExplorePath(size, corridor(), START, traits, createRng(1), DEFAULT_CONFIG)
    expect(explore(null)).toEqual(plain)
  })

  it('is weaker with lower confidence', () => {
    // A 0.05 confidence pull (about 1 step over 40 tiles) cannot beat 3 steps of noise.
    const lures = [0, 1, 2, 3, 4, 5].map((seed) =>
      end(
        chooseExplorePath(size, corridor(), START, traits, createRng(seed), DEFAULT_CONFIG, {
          lure: { pos: { x: 0, y: ROW }, confidence: 0.05 },
        }),
      ),
    )
    const strong = [0, 1, 2, 3, 4, 5].map((seed) =>
      end(
        chooseExplorePath(size, corridor(), START, traits, createRng(seed), DEFAULT_CONFIG, {
          lure: { pos: { x: 0, y: ROW }, confidence: 0.9 },
        }),
      ),
    )
    expect(strong.every((pos) => pos!.x === 10)).toBe(true)
    expect(lures.filter((pos) => pos!.x === 10).length).toBeLessThanOrEqual(strong.length)
  })
})

describe('explorePlan lure choice', () => {
  it('follows heard water while no water can be walked to', () => {
    const memory = corridor()
    memory.heard = waterFact({ x: 0, y: ROW })
    expect(explorePlan(input(memory))?.target).toEqual({ x: 10, y: ROW })
  })

  it('ignores heard water once remembered water can be reached', () => {
    const memory = corridor({ water: true })
    memory.heard = waterFact({ x: 0, y: ROW })
    const plain = explorePlan(input(corridor({ water: true })))
    expect(explorePlan(input(memory))).toEqual(plain)
  })

  it('ignores hearsay below minConfidence', () => {
    const memory = corridor()
    memory.heard = { 'water:x': fact('water', { x: 0, y: ROW }, 0.1) }
    expect(explorePlan(input(memory))).toEqual(explorePlan(input(corridor())))
  })

  it('ignores hearsay when knowledge is disabled', () => {
    const config: SimConfig = {
      ...DEFAULT_CONFIG,
      social: { ...DEFAULT_CONFIG.social, knowledge: { ...DEFAULT_CONFIG.social.knowledge, enabled: false } },
    }
    const memory = corridor()
    memory.heard = waterFact({ x: 0, y: ROW })
    expect(explorePlan(input(memory, config))).toEqual(explorePlan(input(corridor(), config)))
  })

  it('does not change first-hand memory', () => {
    const memory = corridor()
    memory.heard = waterFact({ x: 0, y: ROW })
    const before = JSON.stringify(memory)
    explorePlan(input(memory))
    expect(JSON.stringify(memory)).toBe(before)
  })
})
