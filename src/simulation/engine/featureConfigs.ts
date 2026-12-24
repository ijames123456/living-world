/**
 * People with a sex, an age and a limited life (v2.2, D-081). The whole block is absent when the
 * feature is off. It is not in `DEFAULT_CONFIG`, so `mergeConfig` cannot fill a key that a save
 * lacks: every field is stored from the first version, the ones not yet used included.
 */
export interface PopulationConfig {
  adultAgeTicks: number
  lifespanTicks: number
  lifespanSpreadTicks: number
  /** Founders start this much past adulthood at most. */
  founderExtraAgeTicks: number
  birthAffinity: number
  birthDistance: number
  birthCooldownTicks: number
  maxPopulation: number
  traitNoise: number
  parentChildAffinity: number
  hp: { max: number; hungerDrain: number; thirstDrain: number; regen: number; wolfDamage: number }
}

export const POPULATION_CONFIG: PopulationConfig = {
  adultAgeTicks: 7200,
  lifespanTicks: 43_200,
  lifespanSpreadTicks: 7200,
  founderExtraAgeTicks: 7200,
  birthAffinity: 15,
  birthDistance: 2,
  birthCooldownTicks: 4320,
  maxPopulation: 30,
  traitNoise: 0.1,
  parentChildAffinity: 10,
  hp: { max: 100, hungerDrain: 100 / 1440, thirstDrain: 100 / 720, regen: 100 / 4320, wolfDamage: 30 },
}

/** What New Game turns on (D-111): the cap of 50. `POPULATION_CONFIG` keeps 30 for tests and pinned runs. */
export const NEW_GAME_POPULATION: PopulationConfig = { ...POPULATION_CONFIG, maxPopulation: 50 }

/**
 * Shelter owners (docs/architecture/SHELTER_ACCESS.md). The block is absent when the feature is
 * off, and its presence is the switch: a shelter then admits only its builder, the builder's kin,
 * the guests the family let in and, once the whole family is dead, anyone. It needs `population`,
 * because kin are read from `population.records`. Not in `DEFAULT_CONFIG`, so `mergeConfig` cannot
 * fill it as a whole; it fills missing keys of a block the save already has.
 */
export interface ShelterAccessConfig {
  /** A host grants a request only at this affinity or more (9.3). */
  grantMinAffinity: number
  /** A host grants a request only at this familiarity or more (9.3). */
  grantMinFamiliarity: number
  /** Ticks after a refusal before the requester asks again about that shelter (9.2). */
  refusalCooldownTicks: number
  /** A human does not ask a host it likes less than this (9.11 item 5). */
  askMinAffinity: number
  /**
   * Beds of a shelter kept for its builder, the builder's kin and guests (D-085). Anyone else
   * enters only while the shelter has more than this many free beds. Absent: a human who is not
   * family is barred outright, as in PR 1 (D-083). When set, nobody is barred: a stranger is turned
   * away at the door once the free beds are down to this number, and remembers the shelter as full.
   */
  kinReservedPlaces?: number
}

/** The config block that turns shelter owners on with the PR 1 rule (outsiders barred), for tests. */
export const SHELTER_ACCESS_CONFIG: ShelterAccessConfig = {
  grantMinAffinity: 10,
  grantMinFamiliarity: 10,
  refusalCooldownTicks: 1440,
  askMinAffinity: 0,
}

/** What New Game turns on (D-085): one of the `shelterCapacity` beds is kept for family. */
export const NEW_GAME_SHELTER_ACCESS: ShelterAccessConfig = { ...SHELTER_ACCESS_CONFIG, kinReservedPlaces: 1 }

/**
 * Animals lie down on a fixed cycle (D-113): the first `restTicks` of every `periodTicks`, shifted
 * per animal so they do not all lie down at once.
 */
export interface RestConfig {
  periodTicks: number
  restTicks: number
}

/** What New Game gives deer and wolves (D-113): a quarter of the time lying down. */
export const REST_CONFIG: RestConfig = { periodTicks: 240, restTicks: 60 }

/**
 * Wolves (T-043 C4). The whole block is absent when the feature is off, as `population` is, and it
 * needs `population`: a bite takes HP. Not in `DEFAULT_CONFIG`, so `mergeConfig` cannot fill it.
 */
export interface WolfConfig {
  /** Wolves placed when the world is made; fewer when there is too little room. */
  count: number
  /** A wolf moves or bites once every this many ticks. */
  moveEveryTicks: number
  /** A wolf chases a human resting outdoors within this many orthogonal steps. */
  senseRadius: number
  /** A wolf starts at least this far (Chebyshev, across joined edges) from every spawn point. */
  minSpawnDistance: number
  /** The same human is not bitten again for this many ticks. */
  humanCooldownTicks: number
  /** A wolf that has bitten only wanders for this many ticks. */
  satedTicks: number
  /** For this many ticks after a bite a human is alarmed: it walks further to a shelter or builds one. */
  alarmTicks: number
  /** An alarmed human accepts `ai.maxShelterSteps` times this to reach a shelter. */
  alarmShelterStepsFactor: number
  /** When a wolf lies down; absent in older saves, which means it never does. */
  rest?: RestConfig
}

export const WOLF_CONFIG: WolfConfig = {
  count: 6,
  moveEveryTicks: 2,
  senseRadius: 6,
  minSpawnDistance: 30,
  humanCooldownTicks: 360,
  satedTicks: 720,
  alarmTicks: 1440,
  alarmShelterStepsFactor: 2,
}

/**
 * Experience changes personality (D-091). The block is absent when the feature is off, and its
 * presence is the switch. Not in `DEFAULT_CONFIG`, so `mergeConfig` cannot fill it.
 */
export interface TraitDriftConfig {
  /** A trait never moves further than this from its birth value. */
  maxShift: number
  /** Share of every shift lost each simulated day. */
  dailyReturn: number
  /** Multiplies every change of the rule table. */
  gain: number
}

export const TRAIT_DRIFT_CONFIG: TraitDriftConfig = { maxShift: 0.2, dailyReturn: 0.1, gain: 1 }

/** A shift from `innate` this large can change how a human is described (D-091). */
export const TRAIT_SHIFT_NOTABLE = 0.1

/**
 * Tells whether a shift is large enough to matter. The margin absorbs rounding: 0.6 - 0.5 is a
 * little under 0.1.
 *
 * @param shift - `personality` minus `innate`, or its size.
 * @returns True from `TRAIT_SHIFT_NOTABLE` in either direction.
 */
export function isNotableShift(shift: number): boolean {
  return Math.abs(shift) >= TRAIT_SHIFT_NOTABLE - 1e-9
}

/**
 * Communities (V3_COMMUNITIES.md section 3, D-104). The block is absent when the feature is off,
 * and its presence is the switch. Not in `DEFAULT_CONFIG`, so `mergeConfig` cannot fill it.
 */
export interface CommunitiesConfig {
  /** A human wants another only at this affinity or more, before the sociability spread. */
  joinAffinity: number
  /** A human wants another only at this familiarity or more. */
  joinFamiliarity: number
  /** The affinity threshold is `joinAffinity + (0.5 - sociability) * sociabilitySpread`. */
  sociabilitySpread: number
  /** Comfortable group size is `comfortBase + comfortPerSociability * sociability`. */
  comfortBase: number
  comfortPerSociability: number
  /** Mean affinity to known members under this: the group feels cold. */
  leaveBelow: number
  /** Ticks between two reviews of a membership. */
  reviewEveryTicks: number
  /** Ticks without seeing or hearing of a member before the entry lapses. */
  forgetMemberTicks: number
  /** Members settle around the group's home. Off by default (D-112). */
  settle: boolean
  /** Confidence factor of a second-hand fact, 0 <= value < 1; 0 means none is passed on. */
  relayFactor: number
}

/** The config block that turns communities on. */
export const COMMUNITIES_CONFIG: CommunitiesConfig = {
  joinAffinity: 15,
  joinFamiliarity: 20,
  sociabilitySpread: 10,
  comfortBase: 4,
  comfortPerSociability: 8,
  leaveBelow: 5,
  reviewEveryTicks: 1440,
  forgetMemberTicks: 7200,
  settle: false,
  relayFactor: 0.8,
}
