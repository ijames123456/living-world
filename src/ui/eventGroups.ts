import type { SimEvent } from '../simulation/engine/types'

export type EventOf<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>

export const BODY_TYPES = [
  'human.need_critical',
  'human.discovered',
  'human.ate',
  'human.drank',
  'human.rested',
  'human.found_empty',
] as const satisfies readonly SimEvent['type'][]
export type BodyEvent = EventOf<(typeof BODY_TYPES)[number]>
const BODY_SET: ReadonlySet<SimEvent['type']> = new Set(BODY_TYPES)

export const SOCIAL_TYPES = [
  'human.met',
  'human.invited',
  'human.declined',
  'human.conversation_started',
  'human.shared_knowledge',
  'human.confirmed_knowledge',
  'human.conversed',
  'human.shared_food',
  'human.shelter_granted',
  'human.shelter_refused',
  'human.shelter_turned_away',
  'human.founded_group',
  'human.joined_group',
  'human.split_group',
  'human.left_group',
] as const satisfies readonly SimEvent['type'][]
export type SocialEvent = EventOf<(typeof SOCIAL_TYPES)[number]>
const SOCIAL_SET: ReadonlySet<SimEvent['type']> = new Set(SOCIAL_TYPES)

export type CreatorEvent = Extract<SimEvent, { type: `creator.${string}` }>

/** The four groups the Event Log can filter by. */
export type EventGroup = 'body' | 'social' | 'life' | 'creator'

/** Groups in the order shown in the filter row. */
export const EVENT_GROUPS: readonly EventGroup[] = ['body', 'social', 'life', 'creator']

/**
 * Flips one group in a set, returning a new set.
 *
 * @param groups - The groups that are on.
 * @param group - The group to flip.
 * @returns A new set with the group added or removed.
 */
export function toggleGroup(groups: ReadonlySet<EventGroup>, group: EventGroup): Set<EventGroup> {
  const next = new Set(groups)
  if (next.has(group)) next.delete(group)
  else next.add(group)
  return next
}

const SEVERE_SET: ReadonlySet<SimEvent['type']> = new Set(['human.died', 'human.need_critical', 'world.extinct'])

/**
 * Tells whether an event is about the body of one human: needs, discoveries, eating, drinking, rest.
 *
 * @param event - The event to test.
 * @returns True for a body event.
 */
export function isBodyEvent(event: SimEvent): event is BodyEvent {
  return BODY_SET.has(event.type)
}

/**
 * Tells whether an event is between two humans: meeting, talking, sharing, shelter requests.
 *
 * @param event - The event to test.
 * @returns True for a social event.
 */
export function isSocialEvent(event: SimEvent): event is SocialEvent {
  return SOCIAL_SET.has(event.type)
}

/**
 * Tells whether an event is the Creator's doing.
 *
 * @param event - The event to test.
 * @returns True for a Creator event.
 */
export function isCreatorEvent(event: SimEvent): event is CreatorEvent {
  return event.type.startsWith('creator.')
}

/**
 * The filter group of an event. Anything that is not body, social or Creator is life.
 *
 * @param event - The event to classify.
 * @returns The group of the event.
 */
export function groupOf(event: SimEvent): EventGroup {
  if (isBodyEvent(event)) return 'body'
  if (isSocialEvent(event)) return 'social'
  if (isCreatorEvent(event)) return 'creator'
  return 'life'
}

/**
 * Tells whether an event is severe: a death, a critical need or extinction.
 *
 * @param event - The event to test.
 * @returns True for a severe event.
 */
export function isSevere(event: SimEvent): boolean {
  return SEVERE_SET.has(event.type)
}

/**
 * Keeps the events whose group is on. Nothing on means nothing shown.
 *
 * @param events - The events to filter.
 * @param active - The groups that are on.
 * @returns The events of the active groups, same order.
 */
export function filterEvents<T extends SimEvent>(events: readonly T[], active: ReadonlySet<EventGroup>): T[] {
  return events.filter((event) => active.has(groupOf(event)))
}

/**
 * Tells whether a human took part in an event.
 *
 * @param event - The event to test.
 * @param humanId - The human id, or null when none is selected.
 * @returns True when the human is one of the actors.
 */
export function involves(event: SimEvent, humanId: string | null): boolean {
  return humanId !== null && event.actors.includes(humanId)
}
