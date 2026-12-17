import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { toIndex } from '../../src/shared/utils/grid'
import { WOLF_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { decisionSystem } from '../../src/simulation/engine/systems/decision'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { createMemory } from '../../src/simulation/memory/memory'
import type { Percepts } from '../../src/simulation/perception/perceive'
import { listHumans } from '../../src/simulation/selectors'

// T-043 C4: decisionSystem hands life.lastAttackedTick to the planner as DecisionInput.attackedTick.
// The only difference between the two worlds is that tick, and the alarm changes the outcome.

const HERE = { x: 5, y: 50 }
/** 29 steps from HERE: beyond `maxShelterSteps` (25), within twice it (50). */
const MIDDLE = { x: 34, y: 49 }
const TICK = 1000
const EMPTY: Percepts = { tiles: [], food: [], shelters: [], humans: [] }

/** A tired human on known grass with one shelter in memory, only reachable when alarmed. */
function scene(lastAttackedTick: number | undefined): { world: WorldState; human: Human } {
  const sim = toSimConfig(normalizeOptions({ seed: 3 }))
  sim.wolves = structuredClone(WOLF_CONFIG)
  const world = createWorld({ seed: 3, sim })
  world.tick = TICK
  const human = listHumans(world)[0]!
  for (const other of listHumans(world)) if (other !== human) delete world.humans[other.id]
  const size = { width: world.map.width, height: world.map.height }
  human.position = { ...HERE }
  human.needs = { hunger: 100, thirst: 100, energy: 1, social: 100 }
  human.activity = idle(TICK)
  human.memory = createMemory(size.width * size.height)
  for (let y = 40; y <= 60; y++) {
    for (let x = 0; x <= 40; x++) human.memory.tiles[toIndex(size, { x, y })] = 'grass'
  }
  human.memory.places['shelter-1'] = { kind: 'shelter', pos: MIDDLE, size: 3, lastSeenTick: 0 }
  if (human.life) {
    if (lastAttackedTick === undefined) delete human.life.lastAttackedTick
    else human.life.lastAttackedTick = lastAttackedTick
  }
  return { world, human }
}

function decided(lastAttackedTick: number | undefined): Human['activity'] {
  const { world, human } = scene(lastAttackedTick)
  decisionSystem(world, new Map([[human.id, EMPTY]]))
  return human.activity
}

describe('decisionSystem and the wolf alarm (T-043 C4)', () => {
  it('a human bitten less than alarmTicks ago walks to a shelter 29 steps away to rest', () => {
    const activity = decided(TICK - 100)
    expect(activity.kind).toBe('rest')
    expect(activity.path.length).toBeGreaterThan(1)
  })

  it('the same human never bitten, or bitten alarmTicks ago, does not', () => {
    const calm = decided(undefined)
    expect(calm).not.toEqual(decided(TICK - 100))
    expect(decided(TICK - WOLF_CONFIG.alarmTicks)).toEqual(calm)
  })
})
