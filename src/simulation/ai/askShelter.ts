/**
 * Deciding to ask a family for leave to rest in its shelter (docs/architecture/SHELTER_ACCESS.md
 * 9.5). Memory, percepts and the family knowledge in `DecisionInput` only.
 */
import { manhattan, type TilePos } from '../../shared/utils/grid'
import type { Place } from '../memory/memory'
import { compareIds } from '../social/pairs'
import type { DecisionInput } from './decide'
import { approachRoute, cooledDown, occupied } from './social'
import { isBarred, knownShelters, mapSize, restPlan, shelterRoute } from './targets'

export interface AskTarget {
  /** The host to ask. */
  id: string
  /** The shelter to ask about. */
  shelterId: string
  path: TilePos[]
  affinity: number
}

/**
 * The family refused this human about this shelter not long ago (`refusalCooldownTicks`).
 * @param input - What the human knows and perceives this tick.
 * @param place - The remembered shelter.
 * @returns True while the cooldown lasts.
 */
function refusedLately({ tick, config }: DecisionInput, place: Place): boolean {
  return place.refusedTick !== undefined && tick - place.refusedTick < config.shelterAccess!.refusalCooldownTicks
}

/**
 * Barred shelters this human knows, can walk to, and was not refused lately, with the walk length.
 * @param input - What the human knows and perceives this tick.
 * @returns Each shelter's id and route length, in id order.
 */
function askableShelters(input: DecisionInput): { id: string; steps: number }[] {
  const found: { id: string; steps: number }[] = []
  for (const [id, place] of knownShelters(input)) {
    if (!isBarred(input, id) || refusedLately(input, place)) continue
    const path = shelterRoute(input, place)
    if (path) found.push({ id, steps: path.length })
  }
  return found
}

/**
 * Of the shelters `hostId` may grant, the nearest to walk to; ties go to the smaller id.
 * @param input - What the human knows and perceives this tick.
 * @param hostId - The host's id.
 * @param shelters - The shelters that can be asked about.
 * @returns The shelter id, or null if the host may grant none.
 */
function nearestServed(input: DecisionInput, hostId: string, shelters: { id: string; steps: number }[]): string | null {
  let best: { id: string; steps: number } | null = null
  for (const shelter of shelters) {
    if (input.shelterHosts?.get(shelter.id)?.has(hostId) !== true) continue
    if (best === null || shelter.steps < best.steps || (shelter.steps === best.steps && compareIds(shelter.id, best.id) < 0)) {
      best = shelter
    }
  }
  return best?.id ?? null
}

/**
 * Hosts in view to ask, each with the shelter to ask about and a route. Empty when the feature is
 * off, when the human is not tired enough to want a shelter, or when it could rest in one now.
 * Hosts are tried nearest first (ties by id) until `social.maxCandidates` have a route.
 * @param input - What the human knows and perceives this tick.
 * @returns The hosts, nearest first.
 */
export function askTargets(input: DecisionInput): AskTarget[] {
  const { self, config, memory, percepts } = input
  if (input.shelterHosts === undefined || config.shelterAccess === undefined) return []
  if (self.needs.energy >= config.ai.buildBelowEnergy || restPlan(input).id !== null) return []
  const shelters = askableShelters(input)
  if (shelters.length === 0) return []
  const size = mapSize(input)
  const { askMinAffinity } = config.shelterAccess
  const found: AskTarget[] = []
  const hosts = percepts.humans
    .filter((other) => !occupied(other, self.id) && cooledDown(input, other.id))
    .sort((a, b) => manhattan(size, self.position, a.pos) - manhattan(size, self.position, b.pos) || compareIds(a.id, b.id))
  for (const host of hosts) {
    if (found.length >= config.social.maxCandidates) break
    const affinity = memory.humans[host.id]?.affinity ?? 0
    const shelterId = nearestServed(input, host.id, shelters)
    if (affinity < askMinAffinity || shelterId === null) continue
    const path = approachRoute(input, host.pos)
    if (path) found.push({ id: host.id, shelterId, path, affinity })
  }
  return found
}
