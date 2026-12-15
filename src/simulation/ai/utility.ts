import { nextFloat } from '../../shared/rng/rng'
import type { Activity } from '../human/activity'
import type { DecisionInput } from './decide'
import { socializeTargets } from './social'
import {
  begin,
  bushRoute,
  explorePlan,
  knowsShelter,
  restPlan,
  waterRoute,
} from './targets'

const DISTANCE_COST = 0.004
const NOISE = 0.02

export const urgency = (need: number) => (1 - need / 100) ** 2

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

  const water = needs.thirst < actions.drinkUntil ? waterRoute(input) : null
  if (water) consider(urgency(needs.thirst) - travel(water), begin(input, 'drink', water))

  if (inventory.food > 0 && needs.hunger < actions.eatUntil) {
    consider(1.1 * urgency(needs.hunger), begin(input, 'eat', [position]))
  }

  const bush = inventory.food < actions.inventoryCapacity ? bushRoute(input) : null
  if (bush) {
    const stock =
      0.3 * personality.diligence * (1 - inventory.food / actions.inventoryCapacity)
    const score =
      Math.max(urgency(needs.hunger), stock) * (0.8 + 0.4 * personality.diligence) -
      travel(bush.path)
    consider(score, begin(input, 'gather', bush.path, bush.id))
  }

  if (needs.energy < actions.restUntil) {
    const rest = restPlan(input)
    const score =
      urgency(needs.energy) *
        (knowsShelter(input) ? 1 : 0.6) *
        (0.8 + 0.4 * personality.caution) *
        (needs.thirst > 40 && needs.hunger > 40 ? 1 : 0.3) -
      travel(rest.path)
    consider(score, begin(input, 'rest', rest.path, rest.id))
  }

  if (needs.social < config.social.seekBelow) {
    // The most attractive partner in view; ties go to the lowest id.
    let partner: { score: number; activity: Activity } | null = null
    for (const { id, path, affinity } of socializeTargets(input)) {
      const score =
        urgency(needs.social) * (0.5 + personality.sociability) * (1 + affinity / 200) -
        travel(path)
      if (partner && score <= partner.score) continue
      partner = { score, activity: begin(input, 'socialize', path, id, true) }
    }
    if (partner) consider(partner.score, partner.activity)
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
