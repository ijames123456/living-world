import type { CommunitiesConfig, PopulationConfig, RestConfig, TraitDriftConfig } from './featureConfigs'
import type { SimConfig } from './simConfigTypes'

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
  validateRest('animals.rest', config.animals.rest)
  validateRest('wolves.rest', config.wolves?.rest)
  validateShelterAccess(config)
  validateTraitDrift(config.traitDrift)
  validateCommunities(config.communities)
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
 * A rest block has whole numbers of at least 1, and a rest no longer than its period.
 *
 * @param name - The config path, for the message.
 * @param rest - The block, or undefined when the animals never lie down.
 * @throws When the block or a value is not valid.
 */
function validateRest(name: string, rest: RestConfig | undefined): void {
  if (rest === undefined) return
  if (rest === null || typeof rest !== 'object') throw new TypeError(`${name} must be an object when set, got ${JSON.stringify(rest)}`)
  requireInteger(`${name}.periodTicks`, rest.periodTicks, 1)
  requireInteger(`${name}.restTicks`, rest.restTicks, 1)
  if (rest.restTicks > rest.periodTicks) throw new Error(`${name}.restTicks must not exceed ${name}.periodTicks`)
}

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
 * Checks the communities block when set.
 *
 * @param communities - The block, or undefined when the feature is off.
 * @throws When it is not an object, or a value is missing or out of range.
 */
function validateCommunities(communities: CommunitiesConfig | undefined): void {
  if (communities === undefined) return
  if (communities === null || typeof communities !== 'object' || Array.isArray(communities)) {
    throw new TypeError(`communities must be an object when set, got ${JSON.stringify(communities)}`)
  }
  requireRange('communities.joinAffinity', communities.joinAffinity, -100, 100)
  requireRange('communities.joinFamiliarity', communities.joinFamiliarity, 0, 100)
  requireRange('communities.leaveBelow', communities.leaveBelow, -100, 100)
  for (const key of ['sociabilitySpread', 'comfortBase', 'comfortPerSociability'] as const) {
    requireNumber(`communities.${key}`, communities[key], 0)
  }
  requireInteger('communities.reviewEveryTicks', communities.reviewEveryTicks, 1)
  requireInteger('communities.forgetMemberTicks', communities.forgetMemberTicks, 1)
  if (typeof communities.settle !== 'boolean') throw new TypeError('communities.settle must be a boolean')
  requireRange('communities.relayFactor', communities.relayFactor, 0, 1)
  if (communities.relayFactor === 1) throw new Error('communities.relayFactor must be less than 1')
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
