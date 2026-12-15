import type { NeedKind } from '../engine/types'
import type { Activity } from '../human/activity'
import type { DecisionInput } from './decide'
import { huntTarget } from './hunt'
import { begin, bushRoute, explorePlan, restPlan, stillExploring, waterRoute } from './targets'

/** Priority rules cover survival needs only. Social is scored by Utility AI (D-045). */
export type SurvivalNeed = Exclude<NeedKind, 'social'>

const SERVES: Record<SurvivalNeed, Activity['kind'][]> = {
  thirst: ['drink'],
  hunger: ['eat', 'gather', 'hunt'],
  energy: ['rest'],
}

/** The critical survival needs, lowest first. */
export function urgentNeeds({ self }: DecisionInput): SurvivalNeed[] {
  return self.status.critical
    .filter((need): need is SurvivalNeed => need !== 'social')
    .sort((a, b) => self.needs[a] - self.needs[b])
}

/** A known bush first, else a deer in view (T-031d). */
function findFood(input: DecisionInput): Activity | null {
  const bush = bushRoute(input)
  if (bush) return begin(input, 'gather', bush.path, bush.id)
  const prey = huntTarget(input)
  return prey && begin(input, 'hunt', prey.path, prey.id)
}

/** The activity that serves `need` from a known source, or null if none is known. */
function serve(input: DecisionInput, need: SurvivalNeed): Activity | null {
  const { inventory, position } = input.self
  let next: Activity | null = null
  if (need === 'thirst') {
    const path = waterRoute(input)
    if (path) next = begin(input, 'drink', path)
  } else if (need === 'hunger') {
    if (inventory.food > 0) {
      next = begin(input, 'eat', [position])
    } else {
      next = findFood(input)
    }
  } else {
    const rest = restPlan(input)
    next = begin(input, 'rest', rest.path, rest.id)
  }
  return next
}

/** Returns a new activity, or null to carry on with the current one. */
export function decideUrgent(input: DecisionInput, urgent: SurvivalNeed[]): Activity | null {
  const { activity } = input.self
  const need = urgent[0]!
  // A hunt that started empty-handed serves nothing once there is food to eat.
  const pointless = activity.kind === 'hunt' && input.self.inventory.food > 0
  const serves = (n: SurvivalNeed) => SERVES[n].includes(activity.kind) && !(n === 'hunger' && pointless)
  if (serves(need)) return null
  // Drinking and eating take a few ticks, so once started they are finished. Otherwise the
  // first sip ends the emergency and another need drags the human away again.
  const consuming = activity.kind === 'drink' || activity.kind === 'eat'
  if (consuming && activity.path.length === 0) return null
  // Without this, two critical needs that keep overtaking each other cause dithering.
  if (activity.reason === 'priority' && urgent.some(serves)) {
    return null
  }

  let next = serve(input, need)
  if (!next) {
    if (stillExploring(input)) {
      return activity.reason === 'priority' ? null : { ...activity, reason: 'priority' }
    }
    next = explorePlan(input)
  }
  return next && { ...next, reason: 'priority' }
}
