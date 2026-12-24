import { resolveHeard } from '../../memory/heard'
import { observe, remember } from '../../memory/memory'
import type { Percepts } from '../../perception/perceive'
import { listHumans } from '../../selectors'
import { hasSolidShelters } from '../config'
import type { Human, SimEvent, WorldState } from '../types'

/**
 * Writes what one human sees into its memory and reports what is new to it: first the
 * discoveries, then the humans met for the first time.
 *
 * @param world - The world; only the human's memory changes.
 * @param human - The human that sees.
 * @param percepts - What it sees this tick.
 * @param events - The events of this tick; new ones are added at the end.
 */
function reportObservation(world: WorldState, human: Human, percepts: Percepts, events: SimEvent[]): void {
  const { tick, config } = world
  const solid = hasSolidShelters(config) ? world.map : undefined
  const { discoveries, met } = observe(human.memory, percepts, tick, config.experienceCapacity, solid)
  for (const what of discoveries) {
    events.push({ tick, type: 'human.discovered', actors: [human.id], data: { what } })
  }
  for (const other of met) {
    events.push({ tick, type: 'human.met', actors: [human.id, other], data: {} })
  }
}

/**
 * Settles one human's hearsay against what it has just seen (V2, D-053). A confirmed fact gives
 * an experience and an event, a refuted one only an experience.
 *
 * @param world - The world; only the human's memory changes.
 * @param human - The human whose hearsay is settled, after it has observed this tick.
 * @param events - The events of this tick; new ones are added at the end.
 */
function settleHearsay(world: WorldState, human: Human, events: SimEvent[]): void {
  const { tick, config } = world
  const { confirmed, refuted } = resolveHeard(human.memory, world.map, tick, config.social.knowledge)
  for (const { fromId, sourceId, kind: what } of confirmed) {
    remember(human.memory, { tick, type: 'heard_confirmed', fromId, what }, config.experienceCapacity)
    const data = sourceId === undefined ? { what } : { what, secondHand: true as const }
    events.push({ tick, type: 'human.confirmed_knowledge', actors: [human.id, fromId], data })
  }
  for (const { fromId, kind: what } of refuted) {
    remember(human.memory, { tick, type: 'heard_wrong', fromId, what }, config.experienceCapacity)
  }
}

/**
 * Updates every human's memory from its percepts, in id order. Each human observes first and
 * settles its hearsay second.
 *
 * @param world - The world; the humans' memories change.
 * @param percepts - What each human sees this tick, by human id; every living human has an entry.
 * @param events - The events of this tick; new ones are added at the end.
 */
export function memorySystem(
  world: WorldState,
  percepts: Map<string, Percepts>,
  events: SimEvent[],
): void {
  for (const human of listHumans(world)) {
    reportObservation(world, human, percepts.get(human.id)!, events)
    settleHearsay(world, human, events)
  }
}
