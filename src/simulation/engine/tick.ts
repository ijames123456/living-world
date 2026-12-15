import { needsSystem } from './systems/needs'
import type { Command, SimEvent, TickResult, WorldState } from './types'

/** Advances the world by one simulated minute, mutating it in place (D-014). */
export function tick(world: WorldState, commands: readonly Command[] = []): TickResult {
  const events: SimEvent[] = []
  world.tick += 1
  // Systems run in a fixed order (D-018): commands first, then needs.
  for (const command of commands) throw new Error(`Unknown command: ${String(command)}`)
  needsSystem(world, events)
  return { events }
}
