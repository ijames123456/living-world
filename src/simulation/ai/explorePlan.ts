/** When to explore, and toward which heard place. */
import { compareStrings } from '../../shared/utils/compare'
import { distance } from '../../shared/utils/grid'
import type { Activity } from '../human/activity'
import type { HeardFact } from '../memory/memory'
import type { DecisionInput } from './decide'
import { effectiveConfidence } from '../memory/heard'
import { begin } from './begin'
import { chooseExplorePath, isFrontier, type Lure } from './explore'
import { bushRoute, waterRoute } from './resourceTargets'
import { mapSize, sharedSearch } from './sharedSearch'
import { knowsShelter } from './shelterTargets'

/**
 * True while the current explore trip is still worth finishing.
 * @param input - What the human knows and perceives this tick.
 * @returns True if exploring with path left, and roaming or its target is still a frontier.
 */
export function stillExploring(input: DecisionInput): boolean {
  const { activity } = input.self
  // No time limit: re-picking a far target every so often makes humans dither.
  return (
    activity.kind === 'explore' &&
    activity.path.length > 0 &&
    // A roam has no frontier to lose; a frontier trip ends once it is seen.
    (isFrontier(mapSize(input), input.memory, activity.target!) || !activity.seeking)
  )
}

/**
 * The best heard fact of `kind` above `minConfidence`: most confident, then nearest, then key.
 * @param input - What the human knows and perceives this tick.
 * @param kind - The kind of heard fact.
 * @returns The place as a lure, or null if none qualifies.
 */
function bestHeard(input: DecisionInput, kind: HeardFact['kind']): Lure | null {
  const { memory, tick, self, config } = input
  const knowledge = config.social.knowledge
  let best: Lure | null = null
  let bestDistance = 0
  for (const key of Object.keys(memory.heard).sort(compareStrings)) {
    const fact = memory.heard[key]!
    if (fact.kind !== kind) continue
    const confidence = effectiveConfidence(fact, tick, knowledge)
    if (confidence <= knowledge.minConfidence) continue
    const away = distance(mapSize(input), fact.pos, self.position)
    // Keys are sorted, so a tie keeps the smaller key.
    if (!best || confidence > best.confidence || (confidence === best.confidence && away < bestDistance)) {
      best = { pos: fact.pos, confidence }
      bestDistance = away
    }
  }
  return best
}

/**
 * At most one heard place that fills a need with no known source: water first, then food,
 * then shelter (V2). Hearsay only pulls Explore; the human must see the place itself.
 * @param input - What the human knows and perceives this tick.
 * @returns The lure, or null; always null with `social.knowledge` off.
 */
function lureFor(input: DecisionInput): Lure | null {
  if (!input.config.social.knowledge.enabled || Object.keys(input.memory.heard).length === 0) return null
  return (
    (waterRoute(input) ? null : bestHeard(input, 'water')) ??
    (bushRoute(input) ? null : bestHeard(input, 'food')) ??
    (knowsShelter(input) ? null : bestHeard(input, 'shelter'))
  )
}

/**
 * Plans an explore or roam trip, leaning toward a heard place when one applies. Draws from `input.rng`.
 * @param input - What the human knows and perceives this tick.
 * @returns The explore activity, seeking if it ends on a frontier, or null if nowhere can be walked to.
 */
export function explorePlan(input: DecisionInput): Activity | null {
  const { self, memory, config, rng } = input
  const size = mapSize(input)
  const path = chooseExplorePath(size, memory, self.position, self.personality, rng, config, {
    lure: lureFor(input),
    search: sharedSearch(input),
  })
  if (!path) return null
  const seeking = isFrontier(size, memory, path.at(-1)!)
  return begin(input, 'explore', path, null, seeking)
}
