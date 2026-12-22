import { DEFAULT_CONFIG, SHELTER_ACCESS_CONFIG, validateConfig, type SimConfig } from '../simulation/engine/config'
import type { WorldState } from '../simulation/engine/types'
import { idle } from '../simulation/human/activity'
import { TRAIT_KEYS } from '../simulation/human/createHumans'
import { SimulationStore } from './store'
import { packWorld, unpackWorld } from './tileCodec'

/** Where the autosave lives inside the store. */
export const SAVE_RECORD = 'current'

/** Key used by the old localStorage save; read once to migrate, then removed. */
export const LEGACY_SAVE_KEY = 'living-world:save:v1'

/**
 * Raise this by one whenever the shape of `WorldState` changes (a field added,
 * removed or renamed). Older saves are then dropped instead of crashing the page, unless
 * `OLDEST_UPGRADABLE_SCHEMA` covers them and `restoreWorld` upgrades them.
 */
export const SAVE_SCHEMA = 22

/**
 * Schemas 1 to 12 are upgraded, not dropped: 1 has no `Memory.heard` (V2, D-053); 2 may hold a
 * stale knowledge config; 1 to 3 have no wood trees and no `inventory.wood` (T-030a). Schema 5
 * (T-030b) adds the build config keys, activity `build`, built shelters and
 * `Place.fullSeenTick`; a schema 4 save needs nothing but the config defaults, which
 * `mergeConfig` gives every save. Schema 6 (T-030c) adds the optional `config.startingShelter`;
 * a schema 5 save has none, which means true, so it needs nothing. Older code drops a
 * schema 6 save (one-way, D-062, D-063). Schema 7 (D-064) adds three traits; older humans get
 * the neutral 0.5, which changes nothing in how they behave. Schema 8 (D-069) adds food sharing:
 * the config default (off) is all an older save needs. Schema 9
 * (T-031c) adds animals in the same way: off by default, and `world.animals` stays absent. Schema 10
 * (T-031d) adds hunting: the config defaults are all an older save needs. Schema 11 (D-073)
 * replaces the wood trees with choppable `tree` tiles: see `upgradeToChoppableTrees`. Older
 * code drops a schema 11 save (one-way). Schema 12 (D-075) adds `config.wrap` and `map.wrap`:
 * an older save gets the config default (false), and the map always takes the config's value,
 * so an older world keeps its hard edges. Older code drops a schema 12 save (one-way). Schema 13
 * (D-078) adds `world.creator`, the log of Creator commands: see `upgradeToCreatorLog`. Older code
 * drops a schema 13 save (one-way). Schema 14
 * (D-080) adds the optional `config.solidShelters` and the `structure` tile: an older save has
 * neither, which means shelters are not solid, so it needs nothing. Older code drops a schema 14
 * save (one-way). Schema 15 (D-080, T-042 P5) adds the optional `config.exclusiveSpots`: an older
 * save has none, which means work tiles are not exclusive, so it needs nothing. Older code drops
 * a schema 15 save (one-way). Schema 16 (T-043 C0) writes `Memory.tiles` as run-length text
 * (`tileCodec.ts`): older saves hold arrays, which still load. Older code drops a schema 16 save
 * (one-way). Schema 17 (D-082) adds the optional `config.solidBushes` and the `bush` tile: an
 * older save has neither, which means bushes are walked over, so it needs nothing. Older code
 * drops a schema 17 save (one-way). Schema 18 (T-043 C1, D-081) adds the optional
 * `config.population`, `world.population` and `human.life`: an older save has none, which means
 * nobody has a sex or an age, so it needs nothing. Older code drops a schema 18 save (one-way).
 * Schema 19 (T-043 C4) adds the optional `config.wolves`, `world.wolves`, `world.wolfRng` and
 * `life.lastAttackedTick` in use: an older save has no wolf config, which means no wolves, so it
 * needs nothing and its world stays wolf-free. Older code drops a schema 19 save (one-way).
 * Schema 20 (SHELTER_ACCESS.md PR 1) adds `Shelter.builderId` and `Shelter.level` and the optional
 * `config.shelterAccess`: older shelters get `null` and 0, so they stay open to everyone, and an
 * older save has no config block, which means the feature is off. See `upgradeToShelterOwners`.
 * Older code drops a schema 20 save (one-way).
 * Schema 21 (SHELTER_ACCESS.md PR 2) adds the optional `Shelter.guestIds`, `Place.refusedTick` and
 * `Activity.askShelterId`, and the request keys in `config.shelterAccess`. An older save has none,
 * which means nobody is a guest, so it needs nothing; `mergeConfig` fills the missing config keys.
 * The bump stops schema 20 code from loading a save and silently losing every guest. Older code
 * drops a schema 21 save (one-way).
 * Schema 22 (D-091) adds the optional `config.traitDrift` and `Human.innate`: an older save has
 * neither, which means personality never changes, so it needs nothing. Older code drops a schema
 * 22 save (one-way).
 */
const OLDEST_UPGRADABLE_SCHEMA = 1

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

export interface SaveFile {
  schema: number
  /** As written by `packWorld`; a `WorldState` once `restoreWorld` has unpacked it. */
  world: WorldState
}

/**
 * Wraps a world in the current save format.
 *
 * @param world - The world to save.
 * @returns The save file with its schema number and the packed world.
 */
function saveFile(world: WorldState) {
  return { schema: SAVE_SCHEMA, world: packWorld(world) }
}

/** The part of IndexedDB the save code needs, so tests can pass an in-memory fake. */
export interface SaveStore {
  get(key: string): Promise<unknown>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}

/** The part of `Storage` the one-time migration reads. */
export type LegacyStorage = Pick<Storage, 'getItem' | 'removeItem'>

/**
 * False when the browser refuses (quota, private mode, no IndexedDB).
 *
 * @param store - The storage to write to.
 * @param world - The world to save.
 * @returns True when the write succeeded.
 */
export async function saveWorld(store: SaveStore, world: WorldState): Promise<boolean> {
  try {
    await store.put(SAVE_RECORD, saveFile(world))
    return true
  } catch {
    return false
  }
}

/**
 * Returns the saved world, or null when there is none or it cannot be used.
 *
 * @param store - The storage to read from.
 * @returns The restored world, or null.
 */
export async function loadWorld(store: SaveStore): Promise<WorldState | null> {
  try {
    return restoreWorld(await store.get(SAVE_RECORD))
  } catch {
    return null
  }
}

/**
 * Deletes the saved world. A failed delete is ignored.
 *
 * @param store - The storage to delete from.
 * @returns A promise that settles once the delete was tried.
 */
export async function clearSave(store: SaveStore): Promise<void> {
  try {
    await store.delete(SAVE_RECORD)
  } catch {
    // Nothing to clear.
  }
}

/**
 * Moves an old localStorage save into the store, unless the store already has one.
 * The old key is removed once the copy is in.
 *
 * @param legacy - The old storage that may hold a save.
 * @param store - The storage to copy the save into.
 */
export async function migrateLegacySave(legacy: LegacyStorage, store: SaveStore): Promise<void> {
  try {
    const raw = legacy.getItem(LEGACY_SAVE_KEY)
    if (raw === null) return
    if ((await store.get(SAVE_RECORD)) === undefined) {
      await store.put(SAVE_RECORD, JSON.parse(raw) as unknown)
    }
    legacy.removeItem(LEGACY_SAVE_KEY)
  } catch {
    // Keep the old save where it is; the next start tries again.
  }
}

/**
 * Serialises writes so a slow save of the old world can never land after the new one.
 * Calls run in order; none rejects.
 *
 * @param store - The storage every write goes to.
 * @returns An object with `save` and `clear` that run one at a time.
 */
export function createSaver(store: SaveStore) {
  let chain: Promise<unknown> = Promise.resolve()
  /**
   * Runs a job after the earlier ones have settled.
   *
   * @param job - The storage operation to run.
   * @returns The result of the job.
   */
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const run = chain.then(job)
    chain = run.catch(() => undefined)
    return run
  }
  return {
    /**
     * Saves a world, after the earlier writes.
     *
     * @param world - The world to save.
     * @returns True when the write succeeded.
     */
    save: (world: WorldState) => enqueue(() => saveWorld(store, world)),
    /**
     * Deletes the saved world, after the earlier writes.
     *
     * @returns A promise that settles once the delete was tried.
     */
    clear: () => enqueue(() => clearSave(store)),
  }
}

/**
 * Gzipped JSON of the world, for the user to keep or move.
 *
 * @param world - The world to export.
 * @returns The gzipped save file.
 */
export async function exportWorld(world: WorldState): Promise<Blob> {
  const json = JSON.stringify(saveFile(world))
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Response(stream).blob()
}

/**
 * Reads a file made by `exportWorld`. Returns null for anything else.
 *
 * @param file - The chosen file.
 * @returns The restored world, or null when the file is unusable.
 */
export async function importWorld(file: Blob): Promise<WorldState | null> {
  try {
    const stream = file.stream().pipeThrough(new DecompressionStream('gzip'))
    return restoreWorld(JSON.parse(await new Response(stream).text()) as unknown)
  } catch {
    return null
  }
}

/**
 * Checks that a saved world has the fields every later step reads.
 *
 * @param world - The world from a save file, of unknown shape.
 * @returns True when the version, seed, tick, rng, map size, tiles, humans and resources look right.
 */
function hasValidShape(world: WorldState): boolean {
  const mapSize = world?.config?.mapSize
  return (
    world !== null &&
    typeof world === 'object' &&
    world.version === 1 &&
    Number.isSafeInteger(world.seed) &&
    Number.isSafeInteger(world.tick) &&
    Array.isArray(world.rng) &&
    world.rng.length === 4 &&
    typeof mapSize === 'number' &&
    Number.isSafeInteger(mapSize) &&
    mapSize > 0 &&
    world.map?.tiles?.length === mapSize ** 2 &&
    world.humans !== null &&
    typeof world.humans === 'object' &&
    world.resources !== null &&
    typeof world.resources === 'object'
  )
}

/**
 * Brings a world saved under an older schema up to date, one upgrade after another.
 *
 * @param world - The unpacked world; changed in place.
 * @param schema - The schema the file was saved with.
 */
function upgradeBySchema(world: WorldState, schema: number): void {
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
    if (!hasCreatorLog(world) || !hasPopulation(world) || !hasWolves(world) || !hasShelterOwners(world) || !hasTraitDrift(world)) return null
    return runsCleanly(world) ? world : null
  } catch {
    return null
  }
}

/**
 * Tells whether a value is a non-null object that is not an array.
 *
 * @param value - The value to test.
 * @returns True for a plain record-like object.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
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

/**
 * Adds what schema 2 needs. Leaves a shape it does not recognise alone: `runsCleanly` rejects it.
 *
 * @param world - The world to upgrade; changed in place.
 */
function upgradeFromSchema1(world: WorldState): void {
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
 * Ticks never read `creator`, so `runsCleanly` cannot catch a missing or malformed one.
 *
 * @param world - The upgraded world.
 * @returns True when the log has a records array and whole numbers `nextSeq` and `since`.
 */
function hasCreatorLog(world: WorldState): boolean {
  const log: unknown = world.creator
  return isPlainObject(log) && Array.isArray(log.records) && Number.isSafeInteger(log.nextSeq) && Number.isSafeInteger(log.since)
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

/**
 * Every shelter has a `builderId` that is null or a string and an integer `level` of at least 0.
 * `undefined` would not equal null, so it would silently make a shelter owned by nobody and
 * barred to all, and `runsCleanly` cannot catch that. With the feature on, an owner needs a
 * life record, where kin are read from.
 *
 * @param world - The upgraded world.
 * @returns True when every shelter is well formed.
 */
function hasShelterOwners(world: WorldState): boolean {
  const records: unknown = world.population?.records
  const needsRecord = world.config.shelterAccess !== undefined
  return Object.values(world.structures).every((structure) => {
    const { builderId, level } = structure as { builderId: unknown; level: unknown }
    if (!Number.isSafeInteger(level) || (level as number) < 0) return false
    if (!hasValidGuests((structure as { guestIds?: unknown }).guestIds, needsRecord ? records : undefined, needsRecord)) return false
    if (builderId === null) return true
    if (typeof builderId !== 'string') return false
    return !needsRecord || (isPlainObject(records) && isPlainObject(records[builderId]))
  })
}

/**
 * `guestIds` is absent, or an array of unique strings; with the feature on each has a life record.
 *
 * @param guestIds - The saved guest list, of unknown shape.
 * @param records - The population records, read only when a record is needed.
 * @param needsRecord - True when each guest must have a life record.
 * @returns True when the guest list is valid.
 */
function hasValidGuests(guestIds: unknown, records: unknown, needsRecord: boolean): boolean {
  if (guestIds === undefined) return true
  if (!Array.isArray(guestIds) || guestIds.some((id) => typeof id !== 'string')) return false
  if (new Set(guestIds).size !== guestIds.length) return false
  return !needsRecord || (isPlainObject(records) && guestIds.every((id) => isPlainObject(records[id as string])))
}

/**
 * Checks the life fields of a saved human: sex, finite numbers, a known last harm and attack tick.
 *
 * @param value - The saved life data, of unknown shape.
 * @returns True when every field is valid.
 */
function isLife(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  const numbers = [value.bornTick, value.lifespan, value.hp, value.generation]
  const harm = [undefined, 'hunger', 'thirst', 'wolf'].includes(value.lastHarm as string | undefined)
  const attacked = value.lastAttackedTick === undefined || Number.isFinite(value.lastAttackedTick)
  return harm && attacked && (value.sex === 'male' || value.sex === 'female') && numbers.every((n) => Number.isFinite(n))
}

/**
 * Wolves (T-043 C4) are present exactly when `config.wolves` is: each one keyed by its id, on an
 * integer tile of the map, with a finite `satedUntil`, and the wolf stream beside them. A bad
 * position would not throw, only let a wolf stand off the map, so `runsCleanly` cannot catch it.
 *
 * @param world - The upgraded world.
 * @returns True when the wolf data matches the config.
 */
function hasWolves(world: WorldState): boolean {
  if (world.config.wolves === undefined) return !('wolves' in world) && !('wolfRng' in world)
  const { wolves, wolfRng } = world as { wolves?: unknown; wolfRng?: unknown }
  if (!isPlainObject(wolves) || !Array.isArray(wolfRng) || wolfRng.length !== 4) return false
  const size = world.config.mapSize
  /**
   * Tells whether a coordinate is a whole number inside the map.
   *
   * @param n - The coordinate, of unknown type.
   * @returns True when it is on the map.
   */
  const onMap = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < size
  return Object.entries(wolves).every(([id, wolf]) => {
    if (!isPlainObject(wolf) || wolf.id !== id || !isPlainObject(wolf.pos)) return false
    return onMap(wolf.pos.x) && onMap(wolf.pos.y) && Number.isFinite(wolf.satedUntil)
  })
}

/**
 * Ticks read none of the population data yet, so `runsCleanly` cannot catch it missing or malformed.
 *
 * @param world - The upgraded world.
 * @returns True when there is no population config, or the population data is consistent.
 */
function hasPopulation(world: WorldState): boolean {
  if (world.config.population === undefined) return true
  const population: unknown = world.population
  if (!isPlainObject(population) || !isPlainObject(population.records)) return false
  const { records, rng, nextNumber } = population
  if (!Number.isSafeInteger(nextNumber) || !Array.isArray(rng) || rng.length !== 4) return false
  const living = Object.values(world.humans).every((human) => isLife(human.life) && isOpenRecord(records[human.id]))
  if (!living) return false
  // Both ways: an open record has a human, a closed one has none.
  return Object.entries(records).every(([id, record]) => isRecordOfTheDead(record) && isOpenRecord(record) === (id in world.humans))
}

const DEATH_CAUSES: ReadonlySet<unknown> = new Set(['old_age', 'hunger', 'thirst', 'wolf', 'removed'])

/**
 * Tells whether a saved population record is still open, that is, the human has not died.
 *
 * @param record - The saved record, of unknown shape.
 * @returns True when it is an object with `diedTick` null.
 */
function isOpenRecord(record: unknown): boolean {
  return isPlainObject(record) && record.diedTick === null
}

/**
 * A record is open (no death) or closed with a tick and a known cause.
 *
 * @param record - The saved record, of unknown shape.
 * @returns True when the record is well formed.
 */
function isRecordOfTheDead(record: unknown): boolean {
  if (!isPlainObject(record)) return false
  if (typeof record.name !== 'string' || !Number.isFinite(record.generation) || !Number.isFinite(record.bornTick)) return false
  if (record.diedTick === null) return record.cause === null
  return Number.isFinite(record.diedTick) && DEATH_CAUSES.has(record.cause)
}

/**
 * Tells whether a value holds all seven traits, each a finite number from 0 to 1.
 *
 * @param value - The saved traits, of unknown shape.
 * @returns True when every trait is valid.
 */
function isTraits(value: unknown): boolean {
  if (!isPlainObject(value)) return false
  return TRAIT_KEYS.every((key) => {
    const trait = value[key]
    return typeof trait === 'number' && trait >= 0 && trait <= 1
  })
}

/**
 * With trait drift on, every living human has valid `innate` and `personality`; with it off, none
 * has `innate` (D-091). A bad value would not throw, only turn scores into NaN.
 *
 * @param world - The unpacked world.
 * @returns True when the humans match the config.
 */
function hasTraitDrift(world: WorldState): boolean {
  const on = world.config.traitDrift !== undefined
  return Object.values(world.humans).every((human) =>
    on ? isTraits(human.innate) && isTraits(human.personality) : !('innate' in human),
  )
}

/**
 * Runs a copy for a few ticks and builds a snapshot, so a save that is missing fields is caught here.
 *
 * @param world - The world to probe; it is not changed.
 * @returns True when nothing threw.
 */
function runsCleanly(world: WorldState): boolean {
  try {
    const probe = structuredClone(world)
    const store = new SimulationStore(probe)
    store.runTicks(3)
    store.getSnapshot()
    return true
  } catch {
    return false
  }
}

const DB_NAME = 'living-world'
const DB_VERSION = 1
const OBJECT_STORE = 'saves'

/**
 * Opens the save database, creating its object store on first use.
 *
 * @returns The open database; rejects when IndexedDB is missing or the open fails.
 */
function requestDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'))
      return
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => request.result.createObjectStore(OBJECT_STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened'))
  })
}

/**
 * Makes a function that opens the database once and reuses it; a failed open is retried.
 *
 * @returns The function that gives the database.
 */
function databaseOpener(): () => Promise<IDBDatabase> {
  let opened: Promise<IDBDatabase> | null = null
  return () => {
    opened ??= requestDatabase()
    opened.catch(() => {
      opened = null
    })
    return opened
  }
}

/**
 * Runs one request in its own transaction.
 * Resolves when the transaction has committed, not merely when the request was queued.
 *
 * @param open - Gives the database.
 * @param mode - The transaction mode.
 * @param action - Queues the request on the object store.
 * @returns The result of the request.
 */
async function runTransaction<T>(
  open: () => Promise<IDBDatabase>,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(OBJECT_STORE, mode)
    const request = action(tx.objectStore(OBJECT_STORE))
    tx.oncomplete = () => resolve(request.result)
    // A failed request also aborts, and `tx.error` is only set by then, not yet at `error`.
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
  })
}

/**
 * The real store. Opens the database on first use; every call rejects when IndexedDB is unavailable.
 *
 * @returns A `SaveStore` backed by IndexedDB.
 */
export function indexedDbStore(): SaveStore {
  const open = databaseOpener()
  return {
    /**
     * Reads a value.
     *
     * @param key - The key to read.
     * @returns The stored value, or undefined.
     */
    get: (key) => runTransaction(open, 'readonly', (store) => store.get(key)),
    /**
     * Writes a value.
     *
     * @param key - The key to write.
     * @param value - The value to store.
     */
    put: async (key, value) => {
      await runTransaction(open, 'readwrite', (store) => store.put(value, key))
    },
    /**
     * Removes a value.
     *
     * @param key - The key to remove.
     */
    delete: async (key) => {
      await runTransaction(open, 'readwrite', (store) => store.delete(key))
    },
  }
}
