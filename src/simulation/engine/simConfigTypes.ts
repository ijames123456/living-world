import type { CommunitiesConfig, PopulationConfig, RestConfig, ShelterAccessConfig, TraitDriftConfig, WolfConfig } from './featureConfigs'
import type { NeedKind } from './types'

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
  /** When a deer lies down; absent in older saves, which means it never does. */
  rest?: RestConfig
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
  /** Absent means no communities, as in `DEFAULT_CONFIG` and older saves (D-104). */
  communities?: CommunitiesConfig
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
