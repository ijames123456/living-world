import { nextFloat, type RngState } from '../../shared/rng/rng'
import { distance, type TilePos } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import { homeArea, homeShelter, settledHome, shelterCentre } from '../memory/memory'
import { tileStats } from '../memory/tileStats'
import { askTargets } from './askShelter'
import type { DecisionInput } from './decide'
import { huntTarget } from './hunt'
import { shareTargets } from './share'
import { socializeTargets } from './social'
import {
  areaRoute,
  begin,
  buildAnchors,
  buildPlan,
  bushRoute,
  enterRoute,
  explorePlan,
  knowsUsableShelter,
  mapSize,
  restPlan,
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
/**
 * Weight of building (and of gathering wood for it) once every near shelter turned the human
 * away (T-030b), or while it knows no shelter at all (T-030c). Below the weight of resting in a
 * known shelter when energy is near critical. Without a known shelter building can outweigh
 * resting outside until energy turns critical; the priority rule then makes the human rest.
 */
const BUILD_WEIGHT = 0.5

/** Weight of giving food at neutral generosity (D-069): above an ordinary explore. */
const SHARE_WEIGHT = 0.9
/** Above BUILD_WEIGHT: a family in view is asked before a shelter is built (SHELTER_ACCESS.md 9.5). */
const ASK_WEIGHT = 0.6

/** Weight of hunting with no food and neutral courage (T-031d): about an eager explore. */
const HUNT_WEIGHT = 0.7

/**
 * How pressing a need is, growing with the square of what is missing.
 * @param need - The need level, 0..100.
 * @returns The urgency, 0..1.
 */
const urgency =(need: number) => (1 - need / 100) ** 2

/**
 * The score cost of walking a path.
 * @param path - The path, including the current tile.
 * @returns The cost.
 */
const travel = (path: unknown[]) => DISTANCE_COST * (path.length - 1)

/**
 * The way back into the home area (`homeArea`), if the human is farther from its centre than
 * the roam radius. Others are most often met near home (D-049, D-066). Null with no home.
 * @param input - What the human knows and perceives this tick.
 * @returns The route, or null.
 */
function homeRoute(input: DecisionInput): TilePos[] | null {
  const size = mapSize(input)
  const settled = settledHome(input.memory, size, input.config)
  const home = homeArea(input.memory, size, input.self.position, settled)
  if (!home) return null
  if (distance(size, input.self.position, shelterCentre(home)) <= input.config.ai.roamRadius) return null
  // A home shelter is walked to its door (D-080); a birthplace or group home is one tile.
  return homeShelter(input.memory, size, input.self.position, settled) ? enterRoute(input, home) : areaRoute(input, home)
}

/** Keeps the best activity offered so far. Every offer draws one noise value. */
interface Picker {
  best: Activity | null
  consider: (score: number, activity: Activity) => void
}

/**
 * Creates a picker with no activity yet.
 * @param rng - The random stream the noise is drawn from.
 * @returns The picker.
 */
function createPicker(rng: RngState): Picker {
  let bestScore = -Infinity
  const picker: Picker = {
    best: null,
    /**
     * Keeps `activity` if its noisy score beats the best so far; a tie keeps the earlier one.
     * @param score - The score before noise.
     * @param activity - The activity offered.
     */
    consider: (score, activity) => {
      const noisy = score + (nextFloat(rng) * 2 - 1) * NOISE
      if (noisy <= bestScore) return
      picker.best = activity
      bestScore = noisy
    },
  }
  return picker
}

type Rest = ReturnType<typeof restPlan>

/**
 * Ticks spent walking to and finishing `rest`; 0 without one.
 * @param input - What the human knows and perceives this tick.
 * @param rest - The rest planned, or null.
 * @returns The number of ticks, possibly fractional.
 */
function restDuration({ self, config }: DecisionInput, rest: Rest | null): number {
  const { actions } = config
  const restGain = rest?.id ? actions.restInShelterPerTick : actions.restOutsidePerTick
  return rest
    ? (rest.path.length - 1) / config.tilesPerTick +
        (actions.restUntil - self.needs.energy) / (restGain - config.needs.drainPerTick.energy)
    : 0
}

/**
 * True once the walk to the nearest known source, after any rest, would use up the time
 * left before the need turns critical. On a large map, waiting for the emergency is too late.
 * @param input - What the human knows and perceives this tick.
 * @param restTicks - Ticks of rest spent first.
 * @param need - The need the source serves.
 * @param path - The route to the source.
 * @returns True if the walk must start now.
 */
function mustLeave(
  { self, config }: DecisionInput,
  restTicks: number,
  need: 'hunger' | 'thirst',
  path: unknown[],
): boolean {
  return (
    restTicks + ((path.length - 1) / config.tilesPerTick) * RETURN_MARGIN >=
    (self.needs[need] - config.needs.criticalBelow) / config.needs.drainPerTick[need]
  )
}

/**
 * Offers a drink. Returns whether the walk to water must start now.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the drink is offered to.
 * @param restTicks - Ticks of rest spent first.
 * @returns True if the walk must start now.
 */
function considerWater(input: DecisionInput, picker: Picker, restTicks: number): boolean {
  const { needs } = input.self
  const water = needs.thirst < input.config.actions.drinkUntil ? waterRoute(input) : null
  const leaveForWater = water !== null && mustLeave(input, restTicks, 'thirst', water)
  if (water) {
    const score = urgency(needs.thirst) - travel(water)
    picker.consider(
      leaveForWater ? Math.max(score, LEAVE_NOW) : score,
      begin(input, 'drink', water),
    )
  }
  return leaveForWater
}

/**
 * Offers gathering. Returns whether the walk to food must start now.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker gathering is offered to.
 * @param restTicks - Ticks of rest spent first.
 * @returns True if the walk must start now.
 */
function considerGather(input: DecisionInput, picker: Picker, restTicks: number): boolean {
  const { needs, personality, inventory } = input.self
  const { actions } = input.config
  const bush = inventory.food < actions.inventoryCapacity ? bushRoute(input) : null
  const leaveForFood =
    bush !== null && inventory.food === 0 && mustLeave(input, restTicks, 'hunger', bush.path)
  if (bush) {
    const stock =
      0.3 * personality.diligence * (1 - inventory.food / actions.inventoryCapacity)
    const score =
      Math.max(urgency(needs.hunger), stock) * (0.8 + 0.4 * personality.diligence) -
      travel(bush.path)
    const gather = begin(input, 'gather', bush.path, bush.id)
    picker.consider(leaveForFood ? Math.max(score, LEAVE_NOW) : score, gather)
  }
  return leaveForFood
}

/**
 * Offers a rest, scored lower while thirst or hunger is pressing.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the rest is offered to.
 * @param rest - The rest planned.
 * @param leaveForWater - Whether the walk to water must start now.
 * @param leaveForFood - Whether the walk to food must start now.
 */
function considerRest(
  input: DecisionInput,
  picker: Picker,
  rest: Rest,
  leaveForWater: boolean,
  leaveForFood: boolean,
): void {
  const { needs, personality } = input.self
  const ready = needs.thirst > 40 && needs.hunger > 40 && !leaveForWater && !leaveForFood
  const score =
    urgency(needs.energy) *
      // Without a known shelter a rest is outside and slower, so it waits longer; in a world
      // with no starting shelter this is the start state, and building can win first (T-030c).
      (knowsUsableShelter(input) ? 1 : 0.6) *
      (0.8 + 0.4 * personality.caution) *
      (ready ? 1 : 0.3) -
    travel(rest.path)
  picker.consider(score, begin(input, 'rest', rest.path, rest.id))
}

/**
 * Offers approaching the most attractive partner in view, ties to the lowest id; with none,
 * walking back home when far from it.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the activity is offered to.
 */
function considerSocial(input: DecisionInput, picker: Picker): void {
  const { needs, personality } = input.self
  const { social } = input.config
  // The most attractive partner in view; ties go to the lowest id.
  let partner: { score: number; activity: Activity } | null = null
  const lonely = urgency(needs.social) * (0.5 + personality.sociability)
  for (const { id, path, affinity } of socializeTargets(input)) {
    const score = lonely * (1 + affinity / 200) - travel(path)
    if (partner && score <= partner.score) continue
    partner = { score, activity: begin(input, 'socialize', path, id, true) }
  }
  if (partner) picker.consider(partner.score, partner.activity)
  else {
    // With no one to approach, a lonely human far from home walks back, as a roam.
    const home = homeRoute(input)
    if (home) {
      const score = lonely * social.lonelyHomeWeight - travel(home)
      picker.consider(score, begin(input, 'explore', home))
    }
  }
}

/**
 * Offers giving food to the hungry human in view that scores best on liking and distance (D-069).
 * Ties go to the lowest id.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the gift is offered to.
 */
function considerShare(input: DecisionInput, picker: Picker): void {
  const { generosity } = input.self.personality
  let best: { score: number; activity: Activity } | null = null
  for (const { id, path, affinity } of shareTargets(input)) {
    const score = SHARE_WEIGHT * (0.5 + generosity) * (1 + affinity / 200) - travel(path!)
    if (best && score <= best.score) continue
    best = { score, activity: begin(input, 'share_food', path!, id) }
  }
  if (best) picker.consider(best.score, best.activity)
}

/**
 * Offers asking the best host in view for leave to rest in its shelter. Ties go to the nearer host, then the lowest id.
 * Nothing is offered with `config.shelterAccess` off.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the request is offered to.
 */
function considerAsk(input: DecisionInput, picker: Picker): void {
  const { sociability } = input.self.personality
  let best: { score: number; activity: Activity } | null = null
  for (const { id, shelterId, path, affinity } of askTargets(input)) {
    const score = ASK_WEIGHT * (0.8 + 0.4 * sociability) * (1 + affinity / 200) - travel(path)
    if (best && score <= best.score) continue
    best = { score, activity: { ...begin(input, 'socialize', path, id, true), askShelterId: shelterId } }
  }
  if (best) picker.consider(best.score, best.activity)
}

/**
 * Offers hunting; courage sets the wish, and it fades as the inventory fills (T-031d).
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the hunt is offered to.
 * @param leaveForWater - Whether the walk to water must start now, which rules hunting out.
 */
function considerHunt(input: DecisionInput, picker: Picker, leaveForWater: boolean): void {
  // A chase must not delay a walk to water that has to start now.
  const prey = leaveForWater ? null : huntTarget(input)
  if (!prey) return
  const { needs, inventory, personality } = input.self
  const want = Math.max(urgency(needs.hunger), 1 - inventory.food / input.config.actions.inventoryCapacity)
  const score = HUNT_WEIGHT * (0.5 + personality.courage) * want - travel(prey.path)
  picker.consider(score, begin(input, 'hunt', prey.path, prey.id))
}

/**
 * Offers gathering wood or building, only while the human wants a new shelter (T-030b, T-030c).
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the plan is offered to.
 */
function considerBuild(input: DecisionInput, picker: Picker): void {
  const anchors = buildAnchors(input)
  const plan = anchors && buildPlan(input, anchors)
  if (!plan) return
  const { diligence, patience } = input.self.personality
  const score =
    BUILD_WEIGHT * (0.8 + 0.4 * diligence) * (0.8 + 0.4 * patience) - DISTANCE_COST * plan.path.length
  picker.consider(score, plan)
}

/**
 * Offers exploring, weighted up while no water or food place is known and down for a roam.
 * @param input - What the human knows and perceives this tick.
 * @param picker - The picker the trip is offered to.
 */
function considerExplore(input: DecisionInput, picker: Picker): void {
  const { memory } = input
  const { personality } = input.self
  const explore = explorePlan(input)
  if (explore) {
    const unknown =
      tileStats(memory.tiles).water === 0 ||
      !Object.values(memory.places).some((place) => place.kind === 'food')
    const score =
      (0.15 + 0.35 * personality.curiosity + (unknown ? 0.3 : 0)) * (explore.seeking ? 1 : 0.3)
    picker.consider(score, explore)
  }
}

/**
 * Scores every feasible action from memory and returns the best one. Draws from `input.rng`.
 * @param input - What the human knows and perceives this tick.
 * @returns The best activity, or null if none was offered.
 */
export function decideByUtility(input: DecisionInput): Activity | null {
  const { self, config, rng } = input
  const { needs, inventory, position } = self
  const { actions } = config

  const picker = createPicker(rng)
  // A rest is not interrupted before an emergency, so its length counts as time spent.
  const rest = needs.energy < actions.restUntil ? restPlan(input) : null
  const restTicks = restDuration(input, rest)

  const leaveForWater = considerWater(input, picker, restTicks)

  if (inventory.food > 0 && needs.hunger < actions.eatUntil) {
    picker.consider(1.1 * urgency(needs.hunger), begin(input, 'eat', [position]))
  }

  const leaveForFood = considerGather(input, picker, restTicks)

  if (rest) considerRest(input, picker, rest, leaveForWater, leaveForFood)

  if (needs.social < config.social.seekBelow) considerSocial(input, picker)

  considerShare(input, picker)

  considerAsk(input, picker)

  considerHunt(input, picker, leaveForWater)

  considerBuild(input, picker)

  considerExplore(input, picker)
  return picker.best
}
