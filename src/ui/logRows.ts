import type { LoggedEvent } from '../app/store'

/** One Event Log row: a sentence and the run of events that read the same. */
export interface LogRow {
  /** The newest event of the run; its time is the one shown. */
  event: LoggedEvent
  text: string
  /** Id of the oldest event, so the row keeps its identity while the run grows. */
  key: LoggedEvent['id']
  count: number
}

/**
 * Tells whether two events involve the same humans in the same order.
 *
 * @param a - One event.
 * @param b - The other event.
 * @returns True when the actor lists match.
 */
function sameActors(a: LoggedEvent, b: LoggedEvent): boolean {
  return a.actors.length === b.actors.length && a.actors.every((id, index) => id === b.actors[index])
}

/**
 * Merges neighbouring events that read the same into one row. Events with another one between
 * them stay apart, so the list keeps its time order.
 *
 * @param events - The events as listed, newest first.
 * @param describe - The sentence of an event.
 * @returns The rows, newest first.
 */
export function logRows(events: readonly LoggedEvent[], describe: (event: LoggedEvent) => string): LogRow[] {
  const rows: LogRow[] = []
  for (const event of events) {
    const text = describe(event)
    const last = rows.at(-1)
    if (last?.text === text && sameActors(last.event, event)) {
      last.count += 1
      last.key = event.id
    } else rows.push({ event, text, key: event.id, count: 1 })
  }
  return rows
}
