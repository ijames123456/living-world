import { describe, expect, it } from 'vitest'
import { createRng } from '../../src/shared/rng/rng'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'
import { decide, type DecisionInput } from '../../src/simulation/ai/decide'
import { chooseExplorePath } from '../../src/simulation/ai/explore'
import { decideByUtility } from '../../src/simulation/ai/utility'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import type { Needs, NeedKind, Traits } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import { contains } from '../../src/simulation/world/structures'

const size = { width: DEFAULT_CONFIG.mapSize, height: DEFAULT_CONFIG.mapSize }
const traits: Traits = { curiosity: 0.5, sociability: 0.5, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 }
const ROW = 100
const shelter = { pos: { x: 0, y: ROW - 1 }, size: 3 }

/**
 * Known grass along row 100 from x = 0 to x = `length`, the shelter at its start. With
 * `walled`, the rows beside it are known rock, so its far end is the only frontier.
 * With `water`, a drinking spot lies beside the start.
 */
function corridor(length: number, { walled = false, water = true } = {}): Memory {
  const memory = createMemory(size.width * size.height)
  for (let x = 0; x <= length; x++) {
    memory.tiles[toIndex(size, { x, y: ROW })] = 'grass'
    if (walled) {
      memory.tiles[toIndex(size, { x, y: ROW - 1 })] = 'rock'
      memory.tiles[toIndex(size, { x, y: ROW + 1 })] = 'rock'
    }
  }
  if (water) memory.tiles[toIndex(size, { x: 0, y: ROW - 1 })] = 'water'
  memory.places['shelter-1'] = { kind: 'shelter', ...shelter, lastSeenTick: 0 }
  return memory
}

function input(
  memory: Memory,
  position: TilePos,
  needs: Partial<Needs>,
  critical: NeedKind[] = [],
): DecisionInput {
  return {
    self: {
      id: 'human-1',
      personality: traits,
      needs: { hunger: 100, thirst: 100, energy: 100, social: 100, ...needs },
      position,
      inventory: { food: 0, wood: 0 },
      status: { critical, speedMultiplier: 1 },
      activity: idle(0),
    },
    percepts: { tiles: [], food: [], trees: [], shelters: [], humans: [] },
    memory,
    config: DEFAULT_CONFIG,
    tick: 1000,
    rng: createRng(1),
  }
}

describe('home range by curiosity (D-049)', () => {
  const explore = (memory: Memory, curiosity: number) =>
    chooseExplorePath(size, memory, { x: 0, y: ROW }, { ...traits, curiosity }, createRng(1), DEFAULT_CONFIG)
  const end = (path: TilePos[] | null) => path?.[path.length - 1]

  // With roamRadius 15 and 250 per curiosity squared: 25 tiles at 0.2, 55 at 0.4.
  it('ignores a frontier beyond the range once water is known, and roams near home', () => {
    const target = end(explore(corridor(40, { walled: true }), 0.2))
    expect(target).toBeDefined()
    expect(target!.x).toBeLessThanOrEqual(DEFAULT_CONFIG.ai.roamRadius)
  })

  it('lets a more curious human reach the same frontier', () => {
    expect(end(explore(corridor(40, { walled: true }), 0.4))).toEqual({ x: 40, y: ROW })
  })

  it('lets courage stretch or shrink the range (D-064)', () => {
    const path = chooseExplorePath(
      size,
      corridor(40, { walled: true }),
      { x: 0, y: ROW },
      { ...traits, curiosity: 0.4, courage: 0 },
      createRng(1),
      DEFAULT_CONFIG,
    )
    expect(end(path)!.x).toBeLessThan(40)
  })

  it('does not limit the search before water is known', () => {
    const memory = corridor(40, { walled: true, water: false })
    expect(end(explore(memory, 0))).toEqual({ x: 40, y: ROW })
  })
})

describe('walking home when lonely (D-049)', () => {
  const far = { x: 40, y: ROW }
  const walksHome = (choice: ReturnType<typeof decideByUtility>) =>
    choice?.kind === 'explore' && !choice.seeking && contains(shelter, choice.target!)

  it('walks a lonely human home when no partner is in view', () => {
    expect(walksHome(decideByUtility(input(corridor(60), far, { social: 10 })))).toBe(true)
  })

  it('does not walk home while social is above seekBelow', () => {
    const social = DEFAULT_CONFIG.social.seekBelow + 5
    expect(walksHome(decideByUtility(input(corridor(60), far, { social })))).toBe(false)
  })

  it('does not walk home from within the roam radius', () => {
    const near = { x: DEFAULT_CONFIG.ai.roamRadius, y: ROW }
    expect(walksHome(decideByUtility(input(corridor(60), near, { social: 10 })))).toBe(false)
  })

  it('approaches a partner in view instead of walking home', () => {
    const decision = input(corridor(60), far, { social: 10 })
    decision.percepts.humans.push({ id: 'human-2', pos: { x: 43, y: ROW }, activity: 'idle', targetId: null })
    expect(decideByUtility(decision)?.kind).toBe('socialize')
  })

  it('is never chosen in a survival emergency', () => {
    const decision = input(corridor(60), far, { social: 0, thirst: 10 }, ['thirst', 'social'])
    expect(decide(decision)?.kind).toBe('drink')
  })
})
