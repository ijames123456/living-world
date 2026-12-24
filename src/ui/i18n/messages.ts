import type { TileProblem, ToolMode } from '../../app/store'
import type { Activity, Archetype, DeathCause, Discovery, Experience, NeedKind, Sex, SimEvent, Traits } from '../../simulation/engine/types'
import type { EventGroup } from '../eventGroups'
import type { TabId } from '../inspectorTabs'
import type { WatchReason } from '../watchList'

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
  sawItself: (name: string) => string
  groupTitle: string
  inNoGroup: string
  joinedGroup: string
  believedMembers: string
  noBelievedMembers: string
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

export interface AppMessages {
  loading: string
  save: Record<'idle' | 'saved' | 'failed' | 'badFile', string>
  importWarning: Record<'replacesSave' | 'replacesWorld', string>
  badFile: string
  import: string
  panel: Record<'inspector' | 'creator' | 'status' | 'log', string>
  panels: string
  closePanel: string
  expandPanel: string
  shrinkPanel: string
  extinct: string
}

export interface MenuMessages {
  title: string
  close: string
  paused: string
  export: string
  newWorld: string
  open: string
  openWithKey: string
  noAutosave: string
}

export interface ControlMessages {
  resume: string
  pause: string
  speed: string
  zoom: string
  zoomOut: string
  zoomIn: string
  realSpeedBelowOne: string
  realSpeed: (speed: number) => string
}

export interface NewGameMessages {
  // ui may not import these keys from the app; NewGameDialog indexes by them, so a new one fails the type check.
  preset: Record<'easy' | 'normal' | 'hard', { label: string; description: string }>
  field: Record<'humanCount' | 'lakeCount' | 'groveCount' | 'foodRegrowTicks', { label: string; hint: string }>
  presetSummary: (lakes: number, groves: number, regrow: number) => string
  range: (min: number, max: number, hint: string) => string
  difficulty: string
  fineTune: string
  custom: string
  randomSeed: string
  seedRange: (max: string) => string
  cancel: string
  start: string
  title: string
  intro: string
  replaces: string
  failed: string
}

export interface CreatorMessages {
  tool: Record<ToolMode, { label: string; hint: string }>
  pickHuman: string
  bushGroup: string
  bushHeading: string
  food: string
  tools: string
  sex: string
  archetype: string
  needsGroup: string
  needsHeading: (name: string) => string
  traitsGroup: string
  traitsHeading: (name: string) => string
  remove: (name: string) => string
  newValue: (label: string) => string
  apply: string
}

export interface WorldMessages {
  summary: string
  dateTime: string
  population: string
  allTime: string
  everLived: string
  highestGeneration: string
  deaths: (cause: string) => string
  resources: string
  foodOnMap: string
  emptyBushes: string
  shelterName: (number: string) => string
  shelterOwner: (name: string) => string
  shelters: string
  showOnMap: string
  animals: string
  wolves: string
  groups: string
  groupName: (founder: string, day: number) => string
  groupMembers: (count: number) => string
  ungrouped: string
  staleBeliefs: (count: number) => string
}

export interface WatchMessages {
  title: string
  reason: Record<WatchReason, string>
}

export interface CardMessages {
  /** Accessible name of the card row. */
  region: string
  hide: string
  show: string
}

export interface LogMessages {
  group: Record<EventGroup, string>
  filterLabel: string
  selected: string
  empty: string
  emptyGroup: string
  repeated: (count: number) => string
}

/** Every text of one language. A missing entry fails the type check (D-095). */
export type Locale = 'th' | 'en'

export interface LanguageMessages {
  label: string
}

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
  language: LanguageMessages
  app: AppMessages
  menu: MenuMessages
  controls: ControlMessages
  newGame: NewGameMessages
  creator: CreatorMessages
  world: WorldMessages
  watch: WatchMessages
  cards: CardMessages
  event: EventSentences
  experience: ExperienceSentences
}
