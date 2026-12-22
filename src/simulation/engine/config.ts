import type { NeedKind } from './types'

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

export interface AnimalConfig {
  /** False in `DEFAULT_CONFIG` and older saves: no animals exist. */
  enabled: boolean
  /** Deer placed when the world is made. */
  count: number
  /** Animals take at most one step every this many ticks. */
  moveEveryTicks: number
  /** Ticks a hunter must stand beside a deer to take it (T-031d). */
  huntTicks: number
  /** Food units one deer gives; what does not fit in the inventory is lost. */
  meatPerDeer: number
}

export interface SimConfig {
  mapSize: number
  /**
   * The map's edges join (D-075): walking off one side comes back on the opposite side. False
   * in `DEFAULT_CONFIG` and in older saves; New Game sets true. The map carries it as
   * `TileMap.wrap`.
   */
  wrap: boolean
  /** Noise feature size in tiles, and the value above which the feature appears. */
  forest: { scale: number; threshold: number }
  rock: { scale: number; threshold: number }
  /**
   * The first `nearCount` lakes lie between the two shelter distances; the others anywhere.
   * Without a starting shelter the distances count from the map centre (T-030c), as do the
   * near groves.
   */
  lake: {
    count: number
    nearCount: number
    radius: number
    minShelterDistance: number
    maxShelterDistance: number
    minSpacing: number
  }
  /** The first `nearCount` groves lie within `maxNearDistance` of the shelter. */
  groves: {
    count: number
    nearCount: number
    maxNearDistance: number
    radius: number
    minBushes: number
    maxBushes: number
    minShelterDistance: number
    minSpacing: number
  }
  foodCapacity: number
  /** Wood one `tree` terrain tile holds before it is felled and becomes grass (D-073). Integer, at least 1. */
  woodPerTree: number
  shelterSize: number
  /**
   * Whether the world starts with one shelter near the middle (T-030c, D-063). Absent means
   * true, so old saves and seeded test worlds keep their shelter; New Game sets false: no
   * shelter, humans spawn anywhere on reachable grass and build their own.
   */
  startingShelter?: boolean
  /** Most shelters a world may hold, the first one included (T-030b). Building stops there. */
  maxShelters: number
  /** Most humans resting inside one shelter at a time (T-030b). */
  shelterCapacity: number
  /**
   * Shelters are solid with a south door (D-080): their tiles are `structure`, and a human gets
   * in only from the tile outside the door. Absent means false, as in `DEFAULT_CONFIG` and older
   * saves.
   */
  solidShelters?: boolean
  /**
   * Food bushes are solid (D-082): a bush tile is `bush`, nobody walks over it, and a bush needs
   * grass on all eight tiles round it, so it never cuts a path. Absent means false, as in
   * `DEFAULT_CONFIG` and older saves.
   */
  solidBushes?: boolean
  /**
   * One human per work tile (D-080, T-042 P5): a human drinking, gathering, eating, resting
   * outside, talking, sharing, hunting or building holds its tile, and nobody else works there.
   * Absent means false, as in `DEFAULT_CONFIG` and older saves.
   */
  exclusiveSpots?: boolean
  /** Absent means nobody has a sex or an age, as in `DEFAULT_CONFIG` and older saves. */
  population?: PopulationConfig
  /** Absent means no wolves, as in `DEFAULT_CONFIG` and older saves (T-043 C4). Needs `population`. */
  wolves?: WolfConfig
  /** Absent means anyone may use any shelter, as in `DEFAULT_CONFIG` and older saves. Needs `population`. */
  shelterAccess?: ShelterAccessConfig
  /** Absent means personality never changes, as in `DEFAULT_CONFIG` and older saves (D-091). */
  traitDrift?: TraitDriftConfig
  animals: AnimalConfig
  humanCount: number
  visionRadius: number
  tilesPerTick: number
  /** How many steps a frontier may be further away per unseen tile it would reveal. */
  exploreGain: number
  /** Personal experiences kept per human. */
  experienceCapacity: number
  needs: {
    /** Points lost per tick (one simulated minute). */
    drainPerTick: Record<NeedKind, number>
    criticalBelow: number
    /** Applied while hunger or thirst is critical (D-008). */
    starvingEnergyDrain: number
    starvingSpeed: number
  }
  actions: {
    drinkPerTick: number
    drinkUntil: number
    gatherTicksPerUnit: number
    inventoryCapacity: number
    /** Ticks of work per unit of wood chopped from a tree tile. */
    gatherWoodTicksPerUnit: number
    /** Most wood a human carries. */
    woodInventoryCapacity: number
    foodValue: number
    eatTicksPerUnit: number
    eatUntil: number
    restInShelterPerTick: number
    restOutsidePerTick: number
    restUntil: number
    /** Wood spent on one shelter (T-030b). */
    buildWoodCost: number
    /** Ticks of work on the site to finish one shelter. */
    buildWorkTicks: number
  }
  foodRegrowTicks: number
  ai: {
    /** How long after seeing a bush empty it is worth checking again. */
    emptyBushRecheckTicks: number
    /** Further than this, a tired human rests where it stands. */
    maxShelterSteps: number
    /**
     * Most steps a tired human walks to rest in a shelter. Absent means `maxShelterSteps`. Only the
     * walk to rest reads it: the wish to build and the request for a bed keep `maxShelterSteps`, so
     * a longer walk does not stop shelters being built near the humans.
     */
    restShelterSteps?: number
    /** Once nothing is left to discover, humans roam this close to home. */
    roamRadius: number
    /**
     * Once water is known, frontiers farther from home than
     * `roamRadius + homeRangePerCuriosity * curiosity^2` are not explored (D-049).
     */
    homeRangePerCuriosity: number
    /** Below this energy a human turned away from every near shelter plans to build one (T-030b). */
    buildBelowEnergy: number
    /** A new shelter's centre lies at most this far from a known shelter's centre. */
    buildSiteRadius: number
    /** How long a shelter the human was turned away from counts as full. */
    fullShelterRecheckTicks: number
    /** After a build failed, the human does not plan to build again for this long (T-030b review). */
    buildRetryTicks: number
    /**
     * When true, a tired human whose known shelters are all out of reach (none within
     * `maxShelterSteps` that is not believed full) builds beside its birthplace, else where it
     * stands (T-043 C4a, A7, D-066).
     * Absent means off: the default config, V1 and older saves keep the old rule.
     */
    buildWithoutReachableShelter?: boolean
  }
  social: {
    /** No Socialize while the social need is above this. */
    seekBelow: number
    /** Further than this, a partner is not worth walking to. */
    maxApproachSteps: number
    /** Most reachable partners weighed when choosing whom to approach, nearest first. */
    maxCandidates: number
    /** Most route searches spent finding those partners in one decision. */
    maxRouteSearches: number
    /** How long an initiator waits next to the partner for an answer. */
    answerTimeoutTicks: number
    /**
     * Longest an initiator keeps walking after a partner: ticks since the Socialize began,
     * less ticks spent waiting for an answer. A partner who keeps moving away is then
     * left alone for a while. The check runs in the action phase while walking, so the
     * initiator gives up on the first walking tick past the limit, which can be a tick or
     * so later than the limit itself.
     */
    maxChaseTicks: number
    /**
     * Shortest and longest length of a completed conversation. Each conversation gets one
     * length in this range, derived from the pair and the start tick (no RNG draw).
     */
    conversationTicksMin: number
    conversationTicksMax: number
    /** Social need gained per conversation tick, for each side. */
    gainPerTick: number
    /** Affinity change per conversation at full trait compatibility. */
    affinityPerConversation: number
    /** Largest seeded random change added to the affinity change of a full conversation, either way. */
    affinityNoise: number
    /** Familiarity gained per conversation. */
    familiarityPerConversation: number
    /** Ticks after a conversation or decline before the same pair interacts again. */
    retryAfterTicks: number
    /** An invitation is accepted when the answer score is above this. */
    acceptAbove: number
    /** Largest seeded random change added to the answer score, either way. */
    answerNoise: number
    /** Taken off the answer score while the human is gathering, resting or seeking while exploring. */
    busyPenalty: number
    /**
     * Weight of walking home when lonely, with no partner to approach and home beyond
     * `ai.roamRadius` (D-049).
     */
    lonelyHomeWeight: number
    /** Knowledge transfer in conversation (V2, D-053). */
    knowledge: KnowledgeConfig
    /** Giving food to a hungry human (D-069). */
    sharing: SharingConfig
  }
}

export interface SharingConfig {
  /** Off in the default config and in older saves; on in New Game. */
  enabled: boolean
  /** A human with hunger below this looks hungry to others. */
  hungryBelow: number
  /** Food the giver must carry, so that it keeps some. */
  minFood: number
  /** Ticks before the same pair shares again, in either direction. */
  cooldownTicks: number
  /** Affinity the receiver gains towards the giver. */
  receiverAffinity: number
  /** Affinity the giver gains towards the receiver. */
  giverAffinity: number
  /** Familiarity each side gains. */
  familiarity: number
}

export interface KnowledgeConfig {
  /** Off gives V1 behaviour exactly; used for A/B balance runs. */
  enabled: boolean
  /** Share of a conversation that must take place before facts are told. 1 = completed only. */
  minConversationFraction: number
  /** The speaker's choice weights per kind of fact. */
  kindWeights: { water: number; food: number; shelter: number }
  /** Freshest bushes the speaker considers. */
  foodCandidates: number
  /** A bush last seen longer ago than this is not told. */
  maxFactAgeTicks: number
  /** Hearsay entries kept per human. */
  heardCapacity: number
  /** Confidence at affinity 0. */
  baseConfidence: number
  /** Confidence added per affinity point. */
  trustPerAffinity: number
  /** Hearsay fades to 0 over this many ticks. */
  forgetAfterTicks: number
  /** Below this effective confidence Explore ignores the hearsay. */
  minConfidence: number
  /** Explore cost per tile of distance to the lure, times confidence. */
  lurePerStep: number
  /** Water hearsay within this many tiles of remembered water is redundant. */
  sameWaterRadius: number
  /** Listener affinity gained per new fact. */
  affinityPerNewFact: number
}

export const DEFAULT_CONFIG: SimConfig = {
  mapSize: 256,
  wrap: false,
  forest: { scale: 7, threshold: 0.62 },
  rock: { scale: 4, threshold: 0.8 },
  lake: {
    count: 12,
    nearCount: 2,
    radius: 5,
    minShelterDistance: 14,
    maxShelterDistance: 24,
    minSpacing: 32,
  },
  groves: {
    count: 48,
    nearCount: 4,
    maxNearDistance: 28,
    radius: 2,
    minBushes: 3,
    maxBushes: 5,
    minShelterDistance: 9,
    minSpacing: 12,
  },
  foodCapacity: 5,
  woodPerTree: 3,
  shelterSize: 3,
  maxShelters: 5,
  shelterCapacity: 3,
  animals: { enabled: false, count: 40, moveEveryTicks: 4, huntTicks: 3, meatPerDeer: 3 },
  humanCount: 3,
  visionRadius: 6,
  tilesPerTick: 2,
  exploreGain: 1,
  experienceCapacity: 20,
  needs: {
    // Simulated hours from full to empty: 24, 16, 20, 32 (D-026).
    drainPerTick: {
      hunger: 100 / (24 * 60),
      thirst: 100 / (16 * 60),
      energy: 100 / (20 * 60),
      social: 100 / (32 * 60),
    },
    criticalBelow: 20,
    starvingEnergyDrain: 1.5,
    starvingSpeed: 0.5,
  },
  actions: {
    drinkPerTick: 10,
    drinkUntil: 98,
    gatherTicksPerUnit: 3,
    inventoryCapacity: 5,
    gatherWoodTicksPerUnit: 5,
    woodInventoryCapacity: 3,
    foodValue: 30,
    eatTicksPerUnit: 2,
    eatUntil: 90,
    restInShelterPerTick: 0.25,
    restOutsidePerTick: 0.2,
    restUntil: 95,
    buildWoodCost: 3,
    buildWorkTicks: 30,
  },
  foodRegrowTicks: 360,
  ai: {
    emptyBushRecheckTicks: 720,
    maxShelterSteps: 25,
    roamRadius: 15,
    homeRangePerCuriosity: 250,
    buildBelowEnergy: 70,
    buildSiteRadius: 8,
    fullShelterRecheckTicks: 720,
    buildRetryTicks: 720,
  },
  social: {
    seekBelow: 80,
    maxApproachSteps: 20,
    maxCandidates: 3,
    maxRouteSearches: 6,
    answerTimeoutTicks: 5,
    maxChaseTicks: 30,
    conversationTicksMin: 8,
    conversationTicksMax: 22,
    gainPerTick: 2,
    affinityPerConversation: 5,
    affinityNoise: 2,
    familiarityPerConversation: 5,
    retryAfterTicks: 120,
    acceptAbove: 0.4,
    answerNoise: 0.1,
    busyPenalty: 0.1,
    lonelyHomeWeight: 1.2,
    // First guesses, tuned in T-028 (V2 design, section 7). `enabled` stays false until T-026.
    knowledge: {
      enabled: true,
      minConversationFraction: 1,
      kindWeights: { water: 3, food: 2, shelter: 1 },
      foodCandidates: 3,
      maxFactAgeTicks: 1440,
      heardCapacity: 8,
      baseConfidence: 0.5,
      trustPerAffinity: 0.004,
      forgetAfterTicks: 2880,
      minConfidence: 0.2,
      lurePerStep: 0.5,
      sameWaterRadius: 6,
      affinityPerNewFact: 1,
    },
    sharing: {
      enabled: false,
      hungryBelow: 40,
      minFood: 2,
      cooldownTicks: 240,
      receiverAffinity: 8,
      giverAffinity: 3,
      familiarity: 5,
    },
  },
}

/**
 * True unless the config turns the starting shelter off (T-030c).
 *
 * @param config - The sim config.
 * @returns False only when `startingShelter` is `false`; true when it is absent.
 */
export function hasStartingShelter(config: SimConfig): boolean {
  return config.startingShelter !== false
}

/**
 * True only when the config turns solid shelters on (D-080).
 *
 * @param config - The sim config.
 * @returns True when `solidShelters` is `true`.
 */
export function hasSolidShelters(config: SimConfig): boolean {
  return config.solidShelters === true
}

/**
 * True only when the config turns solid food bushes on (D-082).
 *
 * @param config - The sim config.
 * @returns True when `solidBushes` is `true`.
 */
export function hasSolidBushes(config: SimConfig): boolean {
  return config.solidBushes === true
}

/**
 * True only when the config turns shelter owners on (SHELTER_ACCESS.md).
 *
 * @param config - The sim config.
 * @returns True when a `shelterAccess` block is present.
 */
export function hasShelterAccess(config: SimConfig): boolean {
  return config.shelterAccess !== undefined
}

/**
 * True only when the config turns one human per work tile on (D-080, T-042 P5).
 *
 * @param config - The sim config.
 * @returns True when `exclusiveSpots` is `true`.
 */
export function hasExclusiveSpots(config: SimConfig): boolean {
  return config.exclusiveSpots === true
}

/**
 * True only when the config lets a human with no reachable shelter build one (T-043 C4a, A7).
 *
 * @param config - The sim config.
 * @returns True when `ai.buildWithoutReachableShelter` is `true`.
 */
export function buildsWithoutReachableShelter(config: SimConfig): boolean {
  return config.ai.buildWithoutReachableShelter === true
}

/**
 * Throws a clear error for a config the simulation cannot run (T-030b review).
 *
 * @param config - The config to check; not changed.
 * @throws Error or TypeError naming the first value that is missing, of the wrong type or out of range.
 */
export function validateConfig(config: SimConfig): void {
  requireOptionalBoolean('startingShelter', config.startingShelter)
  requireOptionalBoolean('solidShelters', config.solidShelters)
  requireOptionalBoolean('solidBushes', config.solidBushes)
  requireOptionalBoolean('exclusiveSpots', config.exclusiveSpots)
  requireOptionalBoolean('ai.buildWithoutReachableShelter', config.ai.buildWithoutReachableShelter)
  if (config.ai.restShelterSteps !== undefined) requireInteger('ai.restShelterSteps', config.ai.restShelterSteps, 1)
  validatePopulation(config.population)
  validateWolves(config)
  validateShelterAccess(config)
  validateTraitDrift(config.traitDrift)
  validateWrap(config)
  const { woodInventoryCapacity, buildWoodCost } = config.actions
  if (woodInventoryCapacity < buildWoodCost) {
    throw new Error(
      `actions.woodInventoryCapacity (${woodInventoryCapacity}) must be at least actions.buildWoodCost (${buildWoodCost}), or no human can ever build`,
    )
  }
  const { count, moveEveryTicks, huntTicks, meatPerDeer } = config.animals
  requireInteger('animals.count', count, 0)
  requireInteger('animals.moveEveryTicks', moveEveryTicks, 1)
  requireInteger('animals.huntTicks', huntTicks, 1)
  requireInteger('animals.meatPerDeer', meatPerDeer, 1)
  requireInteger('woodPerTree', config.woodPerTree, 1)
}

/**
 * Checks the population block when set.
 *
 * @param population - The block, or undefined when the feature is off.
 * @throws Error when a value is missing or too low, or the shortest lifespan does not exceed the age of the oldest founder.
 */
function validatePopulation(population: PopulationConfig | undefined): void {
  if (population === undefined) return
  const integers = [
    ['adultAgeTicks', 1],
    ['lifespanTicks', 1],
    ['lifespanSpreadTicks', 0],
    ['founderExtraAgeTicks', 0],
    ['birthAffinity', 0],
    ['birthDistance', 0],
    ['birthCooldownTicks', 0],
    ['maxPopulation', 1],
    ['parentChildAffinity', 0],
  ] as const
  for (const [key, min] of integers) requireInteger(`population.${key}`, population[key], min)
  requireNumber('population.traitNoise', population.traitNoise, 0)
  for (const key of ['max', 'hungerDrain', 'thirstDrain', 'regen', 'wolfDamage'] as const) {
    requireNumber(`population.hp.${key}`, population.hp?.[key], 0)
  }
  const oldestFounder = population.adultAgeTicks + population.founderExtraAgeTicks
  if (population.lifespanTicks - population.lifespanSpreadTicks <= oldestFounder) {
    throw new Error(`population.lifespanTicks minus its spread must be more than the oldest founder's age (${oldestFounder})`)
  }
}

const WOLF_KEYS = [
  'count',
  'moveEveryTicks',
  'senseRadius',
  'minSpawnDistance',
  'humanCooldownTicks',
  'satedTicks',
  'alarmTicks',
  'alarmShelterStepsFactor',
] as const

/**
 * Every wolf value is an integer of at least 1, and wolves need `population` (a bite takes HP).
 *
 * @param config - The config; nothing is checked without a `wolves` block.
 * @throws Error when `population` is absent or a wolf value is not an integer of at least 1.
 */
function validateWolves({ wolves, population }: SimConfig): void {
  if (wolves === undefined) return
  if (population === undefined) throw new Error('wolves need population: a bite takes HP')
  for (const key of WOLF_KEYS) requireInteger(`wolves.${key}`, wolves[key], 1)
}

/**
 * An object when set, and it needs `population`: kin come from `population.records`.
 *
 * @param config - The config; nothing is checked without `shelterAccess`.
 * @throws TypeError when `shelterAccess` is not an object.
 * @throws Error when `population` is absent or a value is out of range.
 */
function validateShelterAccess({ shelterAccess, population }: SimConfig): void {
  if (shelterAccess === undefined) return
  if (shelterAccess === null || typeof shelterAccess !== 'object' || Array.isArray(shelterAccess)) {
    throw new TypeError(`shelterAccess must be an object when set, got ${JSON.stringify(shelterAccess)}`)
  }
  if (population === undefined) throw new Error('shelterAccess needs population: kin are read from population.records')
  requireRange('shelterAccess.grantMinAffinity', shelterAccess.grantMinAffinity, -100, 100)
  requireRange('shelterAccess.grantMinFamiliarity', shelterAccess.grantMinFamiliarity, 0, 100)
  requireRange('shelterAccess.askMinAffinity', shelterAccess.askMinAffinity, -100, 100)
  requireInteger('shelterAccess.refusalCooldownTicks', shelterAccess.refusalCooldownTicks, 1)
  if (shelterAccess.kinReservedPlaces !== undefined) requireInteger('shelterAccess.kinReservedPlaces', shelterAccess.kinReservedPlaces, 0)
}

/**
 * Checks the trait drift block when set.
 *
 * @param traitDrift - The block, or undefined when the feature is off.
 * @throws When it is not an object, or a value is missing or out of range.
 */
function validateTraitDrift(traitDrift: TraitDriftConfig | undefined): void {
  if (traitDrift === undefined) return
  if (traitDrift === null || typeof traitDrift !== 'object' || Array.isArray(traitDrift)) {
    throw new TypeError(`traitDrift must be an object when set, got ${JSON.stringify(traitDrift)}`)
  }
  requireRange('traitDrift.maxShift', traitDrift.maxShift, 0, 1)
  if (traitDrift.maxShift === 0) throw new Error('traitDrift.maxShift must be more than 0')
  requireRange('traitDrift.dailyReturn', traitDrift.dailyReturn, 0, 1)
  requireNumber('traitDrift.gain', traitDrift.gain, 0)
}

/**
 * Requires a finite number within a closed range.
 *
 * @param key - Name of the value, for the message.
 * @param value - The value to check.
 * @param min - Smallest value allowed.
 * @param max - Largest value allowed.
 * @throws Error when the value is not such a number.
 */
function requireRange(key: string, value: unknown, min: number, max: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${key} must be a number from ${min} to ${max}, got ${String(value)}`)
  }
}

/**
 * Requires a finite number of at least `min`.
 *
 * @param key - Name of the value, for the message.
 * @param value - The value to check.
 * @param min - Smallest value allowed.
 * @throws Error when the value is not such a number.
 */
function requireNumber(key: string, value: unknown, min: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) {
    throw new Error(`${key} must be a number of at least ${min}, got ${String(value)}`)
  }
}

/**
 * A joined map must be wider than a full view, so that no human sees the same tile twice or
 * itself from behind (D-075).
 *
 * @param config - The config, read for `wrap`, `mapSize` and `visionRadius`.
 * @throws TypeError when `wrap` is not a boolean.
 * @throws Error when `wrap` is on and the map is too small.
 */
function validateWrap({ wrap, mapSize, visionRadius }: SimConfig): void {
  if (typeof wrap !== 'boolean') throw new TypeError(`wrap must be a boolean, got ${JSON.stringify(wrap)}`)
  if (wrap && mapSize <= 2 * visionRadius) {
    throw new Error(`mapSize (${mapSize}) must be more than twice visionRadius (${visionRadius}) when wrap is on`)
  }
}

/**
 * Requires a boolean when the value is set.
 *
 * @param key - Name of the value, for the message.
 * @param value - The value to check; undefined passes.
 * @throws TypeError when the value is neither undefined nor a boolean.
 */
function requireOptionalBoolean(key: string, value: unknown): void {
  if (value !== undefined && typeof value !== 'boolean') {
    throw new TypeError(`${key} must be a boolean when set, got ${JSON.stringify(value)}`)
  }
}

/**
 * Requires an integer of at least `min`.
 *
 * @param key - Name of the value, for the message.
 * @param value - The value to check.
 * @param min - Smallest value allowed.
 * @throws Error when the value is not such an integer.
 */
function requireInteger(key: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) {
    throw new Error(`${key} must be an integer of at least ${min}, got ${value}`)
  }
}
