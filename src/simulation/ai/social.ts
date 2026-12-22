/** Socialize decisions: whom to approach, how to keep walking, how to answer. Memory and percepts only. */
import { nextFloat } from '../../shared/rng/rng'
import { manhattan, toIndex, type TilePos } from '../../shared/utils/grid'
import { idle, type Activity } from '../human/activity'
import type { Percepts } from '../perception/perceive'
import { compareIds } from '../social/pairs'
import type { DecisionInput } from './decide'
import { urgentNeeds } from './priority'
import { avoidTiles, begin, mapSize, route } from './targets'

type SeenHuman = Percepts['humans'][number]

/**
 * Doing something that cannot be interrupted, or seeking someone else.
 * @param seen - The human in view.
 * @param selfId - The id of the human looking.
 * @returns True if it is not free to talk to this human.
 */
export function occupied(seen: SeenHuman, selfId: string): boolean {
  const { activity, targetId } = seen
  if (activity === 'converse' || activity === 'drink' || activity === 'eat') return true
  return activity === 'socialize' && targetId !== selfId
}

/**
 * Route over remembered grass to a tile beside `pos`, if it is short enough.
 * The search never leaves the area such a route could cover, so a far or cut-off
 * partner costs a small search instead of one over the whole remembered map.
 * @param input - What the human knows and perceives this tick.
 * @param pos - The tile to get beside.
 * @returns The route, or null if there is none within `maxApproachSteps`.
 */
export function approachRoute(input: DecisionInput, pos: TilePos): TilePos[] | null {
  const { maxApproachSteps } = input.config.social
  const from = input.self.position
  const size = mapSize(input)
  if (manhattan(size, from, pos) - 1 > maxApproachSteps) return null
  // Not to a tile where someone else works, nor to a door (D-080); empty unless `exclusiveSpots`.
  const { all } = avoidTiles(input)
  const path = route(
    input,
    (p) => manhattan(size, p, pos) === 1 && (all.size === 0 || !all.has(toIndex(size, p))),
    (p) => manhattan(size, p, from) <= maxApproachSteps,
  )
  return path && path.length - 1 <= maxApproachSteps ? path : null
}

/**
 * Whether enough time has passed since the last interaction with a human to approach it again.
 * @param input - What the human knows and perceives this tick.
 * @param id - The other human's id.
 * @returns True if never met or `social.retryAfterTicks` have passed.
 */
export function cooledDown({ memory, tick, config }: DecisionInput, id: string): boolean {
  const last = memory.humans[id]?.lastInteractionTick ?? null
  return last === null || tick - last >= config.social.retryAfterTicks
}

/**
 * Partners worth approaching: humans in view who are free to talk, not recently met,
 * not just declined by this human (`declinedId`), and reachable within
 * `maxApproachSteps`. The result is ordered by id.
 * Cost is bounded by distance, not affinity: free humans are tried nearest first (ties
 * by id) until `maxCandidates` have a route or `maxRouteSearches` searches are spent.
 * Unreachable humans do not use up a candidate slot, but nearer reachable strangers
 * can leave a farther friend out.
 * @param input - What the human knows and perceives this tick.
 * @returns Each partner's id, route and affinity.
 */
export function socializeTargets(
  input: DecisionInput,
): { id: string; path: TilePos[]; affinity: number }[] {
  const { self, config } = input
  const size = mapSize(input)
  /**
   * The distance from this human to a tile.
   * @param pos - The tile.
   * @returns The Manhattan distance.
   */
  const near = (pos: TilePos) => manhattan(size, self.position, pos)
  const candidates = input.percepts.humans
    .filter(
      (other) =>
        !occupied(other, self.id) &&
        other.id !== input.declinedId &&
        cooledDown(input, other.id) &&
        near(other.pos) - 1 <= config.social.maxApproachSteps,
    )
    .sort((a, b) => near(a.pos) - near(b.pos) || compareIds(a.id, b.id))
    .slice(0, config.social.maxRouteSearches)
  const targets: { id: string; path: TilePos[]; affinity: number }[] = []
  for (const other of candidates) {
    if (targets.length >= config.social.maxCandidates) break
    const path = approachRoute(input, other.pos)
    if (!path) continue
    targets.push({ id: other.id, path, affinity: input.memory.humans[other.id]?.affinity ?? 0 })
  }
  return targets.sort((a, b) => compareIds(a.id, b.id))
}

/**
 * The initiator on its way or waiting for an answer. Returns null to carry on,
 * a new route when the partner has moved, or idle to give up.
 * @param input - What the human knows and perceives this tick.
 * @returns The changed activity, idle, or null.
 */
export function continueSocialize(input: DecisionInput): Activity | null {
  const { self, percepts, tick } = input
  const { activity } = self
  const seen = percepts.humans.find((h) => h.id === activity.targetId)
  if (!seen) return idle(tick)
  const towardsMe = seen.targetId === self.id
  if (seen.activity === 'converse' && towardsMe) return null
  if (occupied(seen, self.id)) return idle(tick)

  /**
   * Stops walking where the human stands.
   * @returns The activity without a path, or null if it has none left.
   */
  const stop = (): Activity | null =>
    activity.path.length > 0 ? { ...activity, path: [], target: { ...self.position } } : null
  // In a mutual invitation the higher id waits for the lower id to come over.
  if (seen.activity === 'socialize' && towardsMe && compareIds(self.id, seen.id) > 0) return stop()
  if (manhattan(mapSize(input), self.position, seen.pos) === 1) return stop()
  if (activity.path.length > 0 && manhattan(mapSize(input), activity.target!, seen.pos) === 1) return null

  const path = approachRoute(input, seen.pos)
  if (!path) return idle(tick)
  // Same Socialize, new route: keep when it began (for the chase limit) and whether the
  // invitation was already made (workTicks > 0), so it is not made again on arrival.
  return {
    ...begin(input, 'socialize', path, seen.id, true),
    startedTick: activity.startedTick,
    workTicks: activity.workTicks,
    // A request for a shelter goes on with the new route (SHELTER_ACCESS.md 9.5).
    ...(activity.askShelterId === undefined ? {} : { askShelterId: activity.askShelterId }),
  }
}

/**
 * Answers an invitation from a human standing beside this one, if there is one to answer.
 * With several inviters the lowest id is answered; the others are ignored.
 * @param input - What the human knows and perceives this tick.
 * @returns The inviter answered and whether it is accepted, or null with nothing to answer.
 */
export function answerInvitation(
  input: DecisionInput,
): { initiatorId: string; accept: boolean } | null {
  const { self } = input
  const { activity } = self
  if (activity.kind === 'converse') return null
  const inviters = invitersBeside(input)
  const urgent = urgentNeeds(input).length > 0

  if (activity.kind === 'socialize') {
    // Mutual invitation: the higher id accepts the lower id's invitation.
    const mutual = inviters.find((h) => h.id === activity.targetId)
    if (!mutual || compareIds(self.id, mutual.id) < 0) return null
    return { initiatorId: mutual.id, accept: !urgent }
  }

  const inviter = inviters[0]
  if (!inviter) return null
  if (urgent || activity.kind === 'drink' || activity.kind === 'eat') {
    return { initiatorId: inviter.id, accept: false }
  }
  return { initiatorId: inviter.id, accept: answerScore(input, inviter.id) > input.config.social.acceptAbove }
}

/**
 * The humans beside this one who invite it, in id order.
 * @param input - What the human knows and perceives this tick.
 * @returns The inviters, lowest id first.
 */
function invitersBeside(input: DecisionInput): SeenHuman[] {
  const { self, percepts } = input
  return percepts.humans
    .filter(
      (h) =>
        h.activity === 'socialize' &&
        h.targetId === self.id &&
        manhattan(mapSize(input), h.pos, self.position) === 1,
    )
    .sort((a, b) => compareIds(a.id, b.id))
}

/**
 * How much the human wants to talk with `inviterId`: lonelier and more sociable humans want it
 * more, so do friends, and a busy human less. Draws one noise value from `input.rng`.
 * @param input - What the human knows and perceives this tick.
 * @param inviterId - The id of the inviter answered.
 * @returns The score, compared with `social.acceptAbove`.
 */
function answerScore(input: DecisionInput, inviterId: string): number {
  const { self, memory, config, rng } = input
  const { activity, needs, personality } = self
  const busy =
    activity.kind === 'gather' ||
    activity.kind === 'gather_wood' ||
    activity.kind === 'build' ||
    activity.kind === 'rest' ||
    (activity.kind === 'explore' && activity.seeking)
  return (
    (1 - needs.social / 100) * (0.5 + personality.sociability) +
    (memory.humans[inviterId]?.affinity ?? 0) / 200 +
    (nextFloat(rng) * 2 - 1) * config.social.answerNoise -
    (busy ? config.social.busyPenalty : 0)
  )
}

/**
 * The activity of a human who accepted: conversing where it stands.
 * @param input - What the human knows and perceives this tick.
 * @param initiatorId - The id of the human who invited.
 * @returns The converse activity.
 */
export function acceptInvitation(input: DecisionInput, initiatorId: string): Activity {
  return begin(input, 'converse', [input.self.position], initiatorId, false)
}
