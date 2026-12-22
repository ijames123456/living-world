import type { TileProblem } from '../../app/store'
import type { Activity, Archetype, DeathCause, Discovery, Experience, NeedKind, Sex, SimEvent, Traits } from '../../simulation/engine/types'
import type { EventGroup } from '../eventGroups'
import type { TabId } from '../inspectorTabs'

/** Turns a human id into a name. */
export type NameOf = (id: string | undefined) => string

/** One sentence per event type: a new type fails the type check in every language. */
export type EventSentences = {
  [T in SimEvent['type']]: (event: Extract<SimEvent, { type: T }>, nameOf: NameOf) => string
}

type ExperienceWith<T extends Experience['type']> = Experience extends infer E
  ? E extends { type: infer K }
    ? T extends K
      ? E & { type: T }
      : never
    : never
  : never

/** One sentence per experience type. */
export type ExperienceSentences = {
  [T in Experience['type']]: (experience: ExperienceWith<T>, nameOf: NameOf) => string
}

export interface InspectorMessages {
  tab: Record<TabId, string>
  tabListLabel: string
  summaryLabel: string
  pickHint: string
  followCamera: string
  identitySex: (sex: Sex) => string
  identityAge: (days: number, generation: number) => string
  parents: (mother: string, father: string) => string
  activity: string
  walking: string
  urgent: string
  foodCarried: string
  woodCarried: string
  alarmed: string
  heardNothing: string
  heardFrom: string
  known: string
  unknown: string
  explored: string
  water: string
  knownShelters: string
  knownBushes: string
  heardGroup: string
  critical: string
  health: string
  metNobody: string
  affinity: string
  familiarity: string
  lastContact: string
  never: string
  lastSeen: string
  noExperiences: string
  actsLike: (archetype: string) => string
  departed: (name: string) => string
  departedSex: (sex: Sex, generation: number) => string
  departedParents: (mother: string, father: string) => string
  died: string
  departedAge: (days: number) => string
}

export interface LogMessages {
  group: Record<EventGroup, string>
  filterLabel: string
  selected: string
  empty: string
  emptyGroup: string
}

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
  /** `clock` is HH:MM. */
  date: (day: number, clock: string) => string
  lastAttack: Record<'minutes' | 'hours' | 'days', (count: number) => string>
  inspector: InspectorMessages
  log: LogMessages
  event: EventSentences
  experience: ExperienceSentences
}
