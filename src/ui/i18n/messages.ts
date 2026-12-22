import type { TileProblem } from '../../app/store'
import type { Activity, Archetype, DeathCause, Discovery, NeedKind, Sex, Traits } from '../../simulation/engine/types'

/** Every text of one language. A missing entry fails the type check (D-095). */
export interface Messages {
  archetype: Record<Archetype, string>
  cause: Record<DeathCause, string>
  sex: Record<Sex, string>
  need: Record<NeedKind, string>
  trait: Record<keyof Traits, string>
  activity: Record<Activity['kind'], string>
  discovery: Record<Discovery, string>
  /** Why a Creator command is refused (V2.1, D-078). */
  problem: Record<TileProblem, string>
}
