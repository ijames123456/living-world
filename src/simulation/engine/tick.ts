import type { Percepts } from '../perception/perceive'
import { applyCommands } from './commands'
import { birthSystem } from '../human/birth'
import { lifeSystem } from '../human/life'
import { traitDriftSystem } from '../human/traitDrift'
import { actionSystem } from './systems/action'
import { animalSystem } from './systems/animals'
import { communitySystem } from './systems/community'
import { decisionSystem } from './systems/decision'
import { memorySystem } from './systems/memory'
import { needsSystem } from './systems/needs'
import { perceptionSystem } from './systems/perception'
import { resourceSystem } from './systems/resources'
import { wolfSystem } from './systems/wolves'
import type { Command, SimEvent, TickResult, WorldState } from './types'

/**
 * Advances the world by one simulated minute, mutating it in place (D-014).
 *
 * @param world - The world.
 * @param commands - Creator commands applied before the minute starts.
 * @returns The events of the commands and of the tick, in order.
 */
export function tick(world: WorldState, commands: readonly Command[] = []): TickResult {
  const events: SimEvent[] = []
  // Commands apply between two ticks, before this one starts (D-078).
  applyCommands(world, commands, events)
  const commandEvents = events.length
  world.tick += 1
  // Systems run in a fixed order (D-018).
  needsSystem(world, events)
  lifeSystem(world, events)
  const percepts: Map<string, Percepts> = perceptionSystem(world)
  memorySystem(world, percepts, events)
  communitySystem(world, events)
  decisionSystem(world, percepts)
  actionSystem(world, events)
  birthSystem(world, events)
  resourceSystem(world)
  animalSystem(world)
  wolfSystem(world, events)
  // Last, and blind to command events (D-091).
  traitDriftSystem(world, events.slice(commandEvents))
  return { events }
}
