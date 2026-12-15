import { nextFloat } from '../../shared/rng/rng'
import { distance, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import { contains } from '../world/structures'
import type { DecisionInput } from './decide'
import { socializeTargets } from './social'
import {
  begin,
  bushRoute,
  explorePlan,
  knowsShelter,
  restPlan,
  route,
  waterRoute,
} from './targets'

const DISTANCE_COST = 0.004
const NOISE = 0.02
/** Walks take longer than the shortest remembered route suggests; this allows for it. */
const RETURN_MARGIN = 1.5
/**
 * The least score of a trip that must start now to arrive before the need turns critical.
 * Above every other score except eating and socializing when those are pressing.
 */
const LEAVE_NOW = 1

const urgency =(need: number) => (1 - need / 100) ** 2

/**
 * The way back into the remembered shelter, if the human is farther from its centre than
 * the roam radius. Others are most often met near home (D-049).
 */
function homeRoute(input: DecisionInput): TilePos[] | null {
  const shelter = Object.values(input.memory.places).find((place) => place.kind === 'shelter')
  if (!shelter) return null
  const area = { pos: shelter.pos, size: shelter.size ?? 1 }
  const half = Math.floor(area.size / 2)
  const centre = { x: area.pos.x + half, y: area.pos.y + half }
  if (distance(input.self.position, centre) <= input.config.ai.roamRadius) return null
  return route(input, (pos) => contains(area, pos))
}

/** Scores every feasible action from memory and returns the best one. */
export function decideByUtility(input: DecisionInput): Activity | null {
  const { self, memory, config, rng } = input
  const { needs, personality, inventory, position } = self
  const { actions } = config

  let best: Activity | null = null
  let bestScore = -Infinity
  const consider = (score: number, activity: Activity) => {
    const noisy = score + (nextFloat(rng) * 2 - 1) * NOISE
    if (noisy <= bestScore) return
    best = activity
    bestScore = noisy
  }
  const travel = (path: unknown[]) => DISTANCE_COST * (path.length - 1)
  // A rest is not interrupted before an emergency, so its length counts as time spent.
  const rest = needs.energy < actions.restUntil ? restPlan(input) : null
  const restTicks = rest
    ? (rest.path.length - 1) / config.tilesPerTick +
      (actions.restUntil - needs.energy) /
        ((rest.id ? actions.restInShelterPerTick : actions.restOutsidePerTick) -
          config.needs.drainPerTick.energy)
    : 0
  // True once the walk to the nearest known source, after any rest, would use up the time
  // left before the need turns critical. On a large map, waiting for the emergency is too late.
  const mustLeave = (need: 'hunger' | 'thirst', path: unknown[]) =>
    restTicks + ((path.length - 1) / config.tilesPerTick) * RETURN_MARGIN >=
    (needs[need] - config.needs.criticalBelow) / config.needs.drainPerTick[need]

  const water = needs.thirst < actions.drinkUntil ? waterRoute(input) : null
  const leaveForWater = water !== null && mustLeave('thirst', water)
  if (water) {
    const score = urgency(needs.thirst) - travel(water)
    consider(leaveForWater ? Math.max(score, LEAVE_NOW) : score, begin(input, 'drink', water))
  }

  if (inventory.food > 0 && needs.hunger < actions.eatUntil) {
    consider(1.1 * urgency(needs.hunger), begin(input, 'eat', [position]))
  }

  const bush = inventory.food < actions.inventoryCapacity ? bushRoute(input) : null
  const leaveForFood = bush !== null && inventory.food === 0 && mustLeave('hunger', bush.path)
  if (bush) {
    const stock =
      0.3 * personality.diligence * (1 - inventory.food / actions.inventoryCapacity)
    const score =
      Math.max(urgency(needs.hunger), stock) * (0.8 + 0.4 * personality.diligence) -
      travel(bush.path)
    const gather = begin(input, 'gather', bush.path, bush.id)
    consider(leaveForFood ? Math.max(score, LEAVE_NOW) : score, gather)
  }

  if (rest) {
    const ready = needs.thirst > 40 && needs.hunger > 40 && !leaveForWater && !leaveForFood
    const score =
      urgency(needs.energy) *
        (knowsShelter(input) ? 1 : 0.6) *
        (0.8 + 0.4 * personality.caution) *
        (ready ? 1 : 0.3) -
      travel(rest.path)
    consider(score, begin(input, 'rest', rest.path, rest.id))
  }

  if (needs.social < config.social.seekBelow) {
    // The most attractive partner in view; ties go to the lowest id.
    let partner: { score: number; activity: Activity } | null = null
    const lonely = urgency(needs.social) * (0.5 + personality.sociability)
    for (const { id, path, affinity } of socializeTargets(input)) {
      const score = lonely * (1 + affinity / 200) - travel(path)
      if (partner && score <= partner.score) continue
      partner = { score, activity: begin(input, 'socialize', path, id, true) }
    }
    if (partner) consider(partner.score, partner.activity)
    else {
      // With no one to approach, a lonely human far from home walks back, as a roam.
      const home = homeRoute(input)
      if (home) {
        const score = lonely * config.social.lonelyHomeWeight - travel(home)
        consider(score, begin(input, 'explore', home))
      }
    }
  }

  const explore = explorePlan(input)
  if (explore) {
    const unknown =
      !memory.tiles.includes('water') ||
      !Object.values(memory.places).some((place) => place.kind === 'food')
    const score =
      (0.15 + 0.35 * personality.curiosity + (unknown ? 0.3 : 0)) * (explore.seeking ? 1 : 0.3)
    consider(score, explore)
  }
  return best
}
