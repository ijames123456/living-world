import type { RngState } from '../../shared/rng/rng'
import type { SimConfig } from '../engine/config'
import type { Human } from '../engine/types'
import type { Activity } from '../human/activity'
import type { Memory } from '../memory/memory'
import type { Percepts } from '../perception/perceive'
import { continueHunt } from './hunt'
import { decideUrgent, urgentNeeds } from './priority'
import { continueShare } from './share'
import { continueSocialize } from './social'
import { stillExploring, withSharedSearch } from './targets'
import { decideByUtility } from './utility'

/** Everything a decision may use. The world itself is deliberately absent (D-016). */
export interface DecisionInput {
  self: Readonly<
    Pick<Human, 'id' | 'personality' | 'needs' | 'position' | 'inventory' | 'status' | 'activity'>
  >
  percepts: Percepts
  memory: Readonly<Memory>
  config: SimConfig
  tick: number
  rng: RngState
  /**
   * The initiator this human declined in this decision, if any. Its decline is recorded
   * only in the action phase, so this keeps the same decision from inviting it back.
   */
  declinedId?: string
  /** Tick of the last wolf bite (`life.lastAttackedTick`, T-043 C4); absent if never bitten. */
  attackedTick?: number
  /**
   * Ids of the shelters this human may not rest in (`config.shelterAccess`, SHELTER_ACCESS.md R3).
   * Family knowledge, given at once, not something it sees. Absent when the feature is off, which
   * means none is barred. The world is not read here: `decisionSystem` works it out.
   */
  barredShelters?: ReadonlySet<string>
  /**
   * Per owned shelter, the living humans who may let this human in (SHELTER_ACCESS.md 9.4). Family
   * knowledge like `barredShelters`, the same for every human. Absent when the feature is off.
   */
  shelterHosts?: ReadonlyMap<string, ReadonlySet<string>>
}

/**
 * Returns a new activity, or null to carry on with the current one.
 * @param input - What the human knows and perceives this tick.
 * @returns The new activity, or null.
 */
export function decide(input: DecisionInput): Activity | null {
  return withSharedSearch(input, () => decideWith(input))
}

/**
 * Picks the decision rule: urgent needs first, then continuing the current activity, then utility.
 * @param input - What the human knows and perceives this tick.
 * @returns A new activity, or null to carry on.
 */
function decideWith(input: DecisionInput): Activity | null {
  const urgent = urgentNeeds(input)
  if (urgent.length > 0) return decideUrgent(input, urgent)

  // An activity runs until it is done or has failed.
  const { kind } = input.self.activity
  if (kind === 'socialize') return continueSocialize(input)
  if (kind === 'share_food') return continueShare(input)
  if (kind === 'hunt') return continueHunt(input)
  const busy = kind === 'explore' ? stillExploring(input) : kind !== 'idle'
  return busy ? null : decideByUtility(input)
}
