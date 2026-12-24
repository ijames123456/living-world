import type { SimConfig } from './simConfigTypes'

export { validateConfig } from './configValidation'
export { DEFAULT_CONFIG } from './defaultConfig'
export {
  COMMUNITIES_CONFIG,
  isNotableShift,
  NEW_GAME_POPULATION,
  NEW_GAME_SHELTER_ACCESS,
  POPULATION_CONFIG,
  SHELTER_ACCESS_CONFIG,
  TRAIT_DRIFT_CONFIG,
  TRAIT_SHIFT_NOTABLE,
  WOLF_CONFIG,
  REST_CONFIG,
} from './featureConfigs'
export type { CommunitiesConfig, PopulationConfig, RestConfig, ShelterAccessConfig, TraitDriftConfig, WolfConfig } from './featureConfigs'
export type { AnimalConfig, KnowledgeConfig, SharingConfig, SimConfig } from './simConfigTypes'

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
