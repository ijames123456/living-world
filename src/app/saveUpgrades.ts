import { DEFAULT_CONFIG } from '../simulation/engine/config'
import type { WorldState } from '../simulation/engine/types'
import { idle } from '../simulation/human/activity'
import { isPlainObject } from './plainObject'

/**
 * Saves made before schema 3 may hold `social.knowledge` from when transfer was still off (T-023
 * to T-025: `enabled: false` and first-guess numbers). They get the current block once. From
 * schema 3 on the saved block is kept, so a deliberate `enabled: false` survives a reload.
 */
const KNOWLEDGE_REFRESH_SCHEMA = 3

/** Saves before schema 4 have no wood (T-030a): `inventory.wood` starts at 0. */
const WOOD_SCHEMA = 4

/** Saves before schema 11 hold wood trees as resources (D-061); D-073 chops `tree` tiles instead. */
const CHOPPABLE_TREES_SCHEMA = 11

/** Config keys of the wood trees that D-073 removed. */
const OBSOLETE_TREE_KEYS = ['treeCount', 'treeNearCount', 'treeNearDistance', 'woodCapacity', 'woodRegrowTicks']

/** Saves before schema 13 have no Creator log (D-078). */
const CREATOR_SCHEMA = 13

/** Saves before schema 20 have no shelter owners (SHELTER_ACCESS.md). */
const SHELTER_OWNERS_SCHEMA = 20

/** Saves before schema 7 lack `courage`, `generosity` and `patience` (D-064). */
const EXTRA_TRAITS_SCHEMA = 7

/**
 * Brings a world saved under an older schema up to date, one upgrade after another.
 *
 * @param world - The unpacked world; changed in place.
 * @param schema - The schema the file was saved with.
 */
export function upgradeBySchema(world: WorldState, schema: number): void {
  if (schema < KNOWLEDGE_REFRESH_SCHEMA) world.config.social.knowledge = structuredClone(DEFAULT_CONFIG.social.knowledge)
  if (schema < WOOD_SCHEMA) upgradeToWood(world)
  if (schema < EXTRA_TRAITS_SCHEMA) upgradeToExtraTraits(world)
  if (schema < CHOPPABLE_TREES_SCHEMA) upgradeToChoppableTrees(world)
  // The map follows the config, the one place a New Game sets it (D-075).
  world.map.wrap = world.config.wrap
  if (schema < CREATOR_SCHEMA) upgradeToCreatorLog(world)
  if (schema < SHELTER_OWNERS_SCHEMA) upgradeToShelterOwners(world)
}

/**
 * Adds what schema 2 needs. Leaves a shape it does not recognise alone: `runsCleanly` rejects it.
 *
 * @param world - The world to upgrade; changed in place.
 */
export function upgradeFromSchema1(world: WorldState): void {
  if (world === null || typeof world !== 'object') return
  if (world.humans === null || typeof world.humans !== 'object') return
  for (const human of Object.values(world.humans)) {
    if (human?.memory && typeof human.memory === 'object') human.memory.heard ??= {}
  }
}

/**
 * Gives an older world the `inventory.wood` it lacks. Wood now comes from `tree` tiles (D-073).
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeToWood(world: WorldState): void {
  for (const human of Object.values(world.humans)) {
    if (human?.inventory && typeof human.inventory === 'object') human.inventory.wood ??= 0
  }
}

/**
 * Moves an older world to choppable `tree` tiles (D-073): the wood tree resources, the
 * remembered trees and the old config keys go. A human gathering wood stops and decides again
 * next tick, since its target tree is gone; the wood it carries is kept. The map is unchanged:
 * the old trees stood on grass, and every `tree` tile starts full.
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeToChoppableTrees(world: WorldState): void {
  dropKind(world.resources, 'tree')
  for (const human of Object.values(world.humans)) {
    dropKind(human?.memory?.places, 'tree')
    if (human?.activity?.kind === 'gather_wood') human.activity = idle(world.tick)
  }
  const config = world.config as unknown as Record<string, unknown>
  for (const key of OBSOLETE_TREE_KEYS) delete config[key]
}

/**
 * Deletes every entry of `kind` from a record of places or resources, if it is one.
 *
 * @param record - A record of places or resources, of unknown shape; changed in place.
 * @param kind - The kind of entry to delete.
 */
function dropKind(record: unknown, kind: string): void {
  if (!isPlainObject(record)) return
  for (const [id, value] of Object.entries(record)) {
    if (isPlainObject(value) && value.kind === kind) delete record[id]
  }
}

/**
 * A missing trait would not throw, only turn scores into NaN, so `runsCleanly` cannot catch it.
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeToExtraTraits(world: WorldState): void {
  for (const human of Object.values(world.humans)) {
    const traits = human?.personality
    if (!traits || typeof traits !== 'object') continue
    traits.courage ??= 0.5
    traits.generosity ??= 0.5
    traits.patience ??= 0.5
  }
}

/**
 * Starts an empty Creator log (D-078). `since` is the tick of the load: commands applied before it,
 * if any, are unknown, so the world cannot be replayed from tick 0.
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeToCreatorLog(world: WorldState): void {
  world.creator ??= { records: [], nextSeq: 1, since: world.tick }
}

/**
 * Older shelters have no owner and no level: they stay open to everyone (SHELTER_ACCESS.md R1).
 * A shape it does not know is left alone, for `hasShelterOwners` to refuse.
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeToShelterOwners(world: WorldState): void {
  for (const structure of Object.values(world.structures ?? {})) {
    if (!isPlainObject(structure)) continue
    structure.builderId ??= null
    structure.level ??= 0
  }
}
