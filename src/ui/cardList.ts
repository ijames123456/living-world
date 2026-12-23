import type { HumanView } from '../app/store'
import type { NeedKind } from '../simulation/engine/types'
import { compareStrings } from '../shared/utils/compare'
import { watchList, type WatchInput, type WatchReason } from './watchList'

export interface LowestNeed {
  kind: NeedKind
  /** Rounded down, like the Needs tab. */
  value: number
  critical: boolean
}

export interface CardView {
  id: string
  name: string
  /** Why the human is watched; null for everyone outside the watch list. */
  reason: WatchReason | null
  activity: HumanView['activity']['kind']
  need: LowestNeed
}

const NEEDS = ['hunger', 'thirst', 'energy', 'social'] as const

/**
 * The need with the smallest value; the first of equals wins.
 *
 * @param human - The human.
 * @returns The need, its value and whether it is critical.
 */
function lowestNeed({ needs, status }: HumanView): LowestNeed {
  const kind = NEEDS.reduce<NeedKind>((low, need) => (needs[need] < needs[low] ? need : low), NEEDS[0])
  return { kind, value: Math.floor(needs[kind]), critical: status.critical.includes(kind) }
}

/**
 * One card per human: the watched ones first in watch list order (at most three, D-096), then
 * the rest by id (`human-2` before `human-10`).
 *
 * @param input - The same input as the watch list.
 * @returns The cards in display order.
 */
export function humanCards(input: Readonly<WatchInput>): CardView[] {
  const watched = watchList(input)
  const rank = new Map(watched.map(({ id }, index) => [id, index]))
  const sorted = input.humans.toSorted(
    (a, b) =>
      (rank.get(a.id) ?? watched.length) - (rank.get(b.id) ?? watched.length) ||
      a.id.length - b.id.length ||
      compareStrings(a.id, b.id),
  )
  return sorted.map((human) => ({
    id: human.id,
    name: human.identity.name,
    reason: watched[rank.get(human.id) ?? -1]?.reason ?? null,
    activity: human.activity.kind,
    need: lowestNeed(human),
  }))
}

/**
 * The order to show: the latest one, or, while held, the shown one with the gone ids dropped and
 * the new ids at the end.
 *
 * @param shown - The ids on screen now.
 * @param latest - The ids in their wanted order.
 * @param held - Whether cards must keep their places.
 * @returns The ids to show.
 */
export function heldOrder(shown: readonly string[], latest: readonly string[], held: boolean): readonly string[] {
  if (!held) return latest
  const alive = new Set(latest)
  const known = new Set(shown)
  return [...shown.filter((id) => alive.has(id)), ...latest.filter((id) => !known.has(id))]
}
