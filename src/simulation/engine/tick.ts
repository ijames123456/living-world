import type { Percepts } from '../perception/perceive'
import { actionSystem } from './systems/action'
import { decisionSystem } from './systems/decision'
import { memorySystem } from './systems/memory'
import { needsSystem } from './systems/needs'
import { perceptionSystem } from './systems/perception'
import { resourceSystem } from './systems/resources'
import type { Command, SimEvent, TickResult, WorldState } from './types'

/** Advances the world by one simulated minute, mutating it in place (D-014). */
export function tick(world: WorldState, commands: readonly Command[] = []): TickResult {
  const events: SimEvent[] = []
  world.tick += 1
  // Systems run in a fixed order (D-018), starting with commands.
  for (const command of commands) throw new Error(`Unknown command: ${String(command)}`)
  needsSystem(world, events)
  const percepts: Map<string, Percepts> = perceptionSystem(world)
  memorySystem(world, percepts, events)
  decisionSystem(world, percepts)
  actionSystem(world, events)
  resourceSystem(world)
  return { events }
}
