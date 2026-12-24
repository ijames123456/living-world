import { DEFAULT_CONFIG, SHELTER_ACCESS_CONFIG, validateConfig, type SimConfig } from '../simulation/engine/config'
import type { WorldState } from '../simulation/engine/types'
import { isPlainObject } from './plainObject'
import { OLDEST_UPGRADABLE_SCHEMA, SAVE_SCHEMA, type SaveFile } from './saveSchema'
import { upgradeBySchema, upgradeFromSchema1 } from './saveUpgrades'
import {
  hasCommunities,
  hasCreatorLog,
  hasPopulation,
  hasShelterOwners,
  hasTraitDrift,
  hasValidShape,
  hasWolves,
  runsCleanly,
} from './saveValidation'
import { unpackWorld } from './tileCodec'

/**
 * Checks a saved record and makes it ready to run. The saved config is kept, so a world
 * made with custom options stays that way; keys the save lacks take the current defaults.
 *
 * @param record - The stored save file, of unknown shape.
 * @returns The world ready to run, or null when the record is unreadable or does not run cleanly.
 */
export function restoreWorld(record: unknown): WorldState | null {
  try {
    const file = record as SaveFile | null
    if (file === null || typeof file !== 'object') return null
    if (!Number.isInteger(file.schema) || file.schema < OLDEST_UPGRADABLE_SCHEMA || file.schema > SAVE_SCHEMA) return null
    const world = file.world
    if (file.schema === OLDEST_UPGRADABLE_SCHEMA) upgradeFromSchema1(world)
    if (!hasValidShape(world)) return null
    world.config = mergeConfig(world.config)
    unpackWorld(world)
    upgradeBySchema(world, file.schema)
    return hasValidFeatures(world) && runsCleanly(world) ? world : null
  } catch {
    return null
  }
}

/**
 * The checks of each optional feature, which running a few ticks would not catch.
 *
 * @param world - The upgraded world.
 * @returns True when every saved feature matches its config.
 */
function hasValidFeatures(world: WorldState): boolean {
  const checks = [hasCreatorLog, hasPopulation, hasWolves, hasShelterOwners, hasTraitDrift, hasCommunities]
  return checks.every((check) => check(world))
}

/**
 * Defaults first, saved values on top, so a key added after the save was made still has a value.
 *
 * @param saved - The config stored in the save.
 * @returns The merged and validated config.
 * @throws When the merged config fails validation.
 */
function mergeConfig(saved: SimConfig): SimConfig {
  /**
   * Merges two plain objects, going into nested objects and replacing every other value.
   *
   * @param base - The default values.
   * @param over - The values that win over the defaults.
   * @returns A new merged object.
   */
  const merge = (base: Record<string, unknown>, over: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...base }
    for (const [key, value] of Object.entries(over)) {
      const current = out[key]
      out[key] = isPlainObject(current) && isPlainObject(value) ? merge(current, value) : value
    }
    return out
  }
  const merged = merge(structuredClone(DEFAULT_CONFIG) as unknown as Record<string, unknown>, saved as unknown as Record<string, unknown>) as unknown as SimConfig
  // The block is the switch, so only a saved one is filled (SHELTER_ACCESS.md 9.2): a key added after the save gets its start value.
  if (isPlainObject(merged.shelterAccess)) merged.shelterAccess = { ...SHELTER_ACCESS_CONFIG, ...merged.shelterAccess }
  // Throws for an unusable config; the caller treats that as an unreadable save.
  validateConfig(merged)
  return merged
}
