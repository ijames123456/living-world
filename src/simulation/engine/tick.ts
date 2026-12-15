import type { Percepts } from '../perception/perceive'
import { actionSystem } from './systems/action'
import { decisionSystem } from './systems/decision'
import { memorySystem } from './systems/memory'
import { needsSystem } from './systems/needs'
import { perceptionSystem } from './systems/perception'
import { resourceSystem } from './systems/resources'
import type { SimEvent, TickResult, WorldState } from './types'

/** Advances the world by one simulated minute, mutating it in place (D-014). */
/** `commands` is outside influence on the world. V1 has none: the Creator only observes. */
export function tick(world: WorldState, commands: readonly never[] = []): TickResult {
  const events: SimEvent[] = []
  world.tick += 1
  // Systems run in a fixed order (D-018), starting with commands.
  if (commands.length > 0) throw new Error(`Unknown command: ${String(commands[0])}`)
  needsSystem(world, events)
  const percepts: Map<string, Percepts> = perceptionSystem(world)
  memorySystem(world, percepts, events)
  decisionSystem(world, percepts)
  actionSystem(world, events)
  resourceSystem(world)
  return { events }
}
