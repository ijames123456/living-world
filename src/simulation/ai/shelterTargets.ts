/** Which remembered shelter to walk to and rest in. */
import { isAlarmed } from '../../shared/utils/alarm'
import { compareStrings } from '../../shared/utils/compare'
import type { TilePos } from '../../shared/utils/grid'
import type { Place } from '../memory/memory'
import type { DecisionInput } from './decide'
import { enterRoute } from './routes'

/**
 * Whether the human remembers any shelter, barred or not.
 * @param input - What the human knows and perceives this tick.
 * @returns True if a shelter is remembered.
 */
export function knowsShelter({ memory }: DecisionInput): boolean {
  return Object.values(memory.places).some((place) => place.kind === 'shelter')
}

/**
 * The shelter's owner and kin bar this human (`config.shelterAccess`); false when the feature is off.
 * @param input - What the human knows and perceives this tick.
 * @param shelterId - The shelter's id.
 * @returns True if the human may not rest in it.
 */
export function isBarred(input: DecisionInput, shelterId: string): boolean {
  return input.barredShelters?.has(shelterId) === true
}

/**
 * Knows a shelter it may rest in. The same as `knowsShelter` when nothing is barred.
 * @param input - What the human knows and perceives this tick.
 * @returns True if such a shelter is remembered.
 */
export function knowsUsableShelter(input: DecisionInput): boolean {
  return knownShelters(input).some(([id]) => !isBarred(input, id))
}

/**
 * Remembered shelters in id order.
 * @param input - What the human knows and perceives this tick.
 * @returns Pairs of id and place.
 */
export function knownShelters({ memory }: DecisionInput): [string, Place][] {
  return Object.entries(memory.places)
    .filter(([, place]) => place.kind === 'shelter')
    .sort(([a], [b]) => compareStrings(a, b))
}

/**
 * The human was turned away from this shelter not long ago, so it counts as full (T-030b).
 * @param place - The remembered shelter.
 * @param input - What the human knows and perceives this tick.
 * @returns True while it is still believed full.
 */
export function believedFull(place: Place, { tick, config }: DecisionInput): boolean {
  return place.fullSeenTick !== undefined && tick - place.fullSeenTick < config.ai.fullShelterRecheckTicks
}

/**
 * Whether a wolf bit the human less than `wolves.alarmTicks` ago (T-043 C4). An alarmed human
 * walks further to a shelter and builds one when none is in reach. Read from
 * `life.lastAttackedTick`, which the cap on experiences cannot push out.
 * @param input - What the human knows and perceives this tick.
 * @returns True while alarmed.
 */
export function alarmed({ attackedTick, tick, config }: DecisionInput): boolean {
  return isAlarmed(attackedTick, tick, config.wolves?.alarmTicks)
}

/**
 * `steps`, times `alarmShelterStepsFactor` when the human is alarmed.
 * @param input - What the human knows and perceives this tick.
 * @param steps - The walk limit when calm.
 * @returns The walk limit that applies now.
 */
function alarmedSteps(input: DecisionInput, steps: number): number {
  return alarmed(input) ? steps * input.config.wolves!.alarmShelterStepsFactor : steps
}

/**
 * Most steps the human walks to a shelter it wants to build beside or ask: `maxShelterSteps`, wider when alarmed.
 * @param input - What the human knows and perceives this tick.
 * @returns The step limit.
 */
function shelterSteps(input: DecisionInput): number {
  return alarmedSteps(input, input.config.ai.maxShelterSteps)
}

/**
 * Most steps the human walks to rest in a shelter: `restShelterSteps` when set, else `maxShelterSteps`,
 * wider when alarmed.
 * @param input - What the human knows and perceives this tick.
 * @returns The step limit.
 */
function restSteps(input: DecisionInput): number {
  return alarmedSteps(input, input.config.ai.restShelterSteps ?? input.config.ai.maxShelterSteps)
}

/**
 * Route into a remembered shelter, or null if it is unreachable or too far to walk tired. `steps`
 * is the longest walk allowed, `maxShelterSteps` (wider when alarmed) when not given.
 * @param input - What the human knows and perceives this tick.
 * @param place - The remembered shelter.
 * @param steps - The longest walk allowed.
 * @returns The route, or null.
 */
export function shelterRoute(input: DecisionInput, place: Place, steps: number = shelterSteps(input)): TilePos[] | null {
  const path = enterRoute(input, { pos: place.pos, size: place.size! })
  return path && path.length - 1 <= steps ? path : null
}

/**
 * Into the nearest shelter near enough that is not believed full or barred, otherwise on the spot.
 * Ties go to the smaller id.
 * @param input - What the human knows and perceives this tick.
 * @returns The route and shelter id; the current tile and a null id to rest on the spot.
 */
export function restPlan(input: DecisionInput): { path: TilePos[]; id: string | null } {
  let best: { path: TilePos[]; id: string } | null = null
  for (const [id, place] of knownShelters(input)) {
    if (isBarred(input, id) || believedFull(place, input)) continue
    const path = shelterRoute(input, place, restSteps(input))
    if (path && (!best || path.length < best.path.length)) best = { path, id }
  }
  return best ?? { path: [input.self.position], id: null }
}
