import type { WorldState } from '../simulation/engine/types'
import { TRAIT_KEYS } from '../simulation/human/createHumans'
import { isPlainObject } from './plainObject'
import { SimulationStore } from './store'

/**
 * Checks that a saved world has the fields every later step reads.
 *
 * @param world - The world from a save file, of unknown shape.
 * @returns True when the version, seed, tick, rng, map size, tiles, humans and resources look right.
 */
export function hasValidShape(world: WorldState): boolean {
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
 * Ticks never read `creator`, so `runsCleanly` cannot catch a missing or malformed one.
 *
 * @param world - The upgraded world.
 * @returns True when the log has a records array and whole numbers `nextSeq` and `since`.
 */
export function hasCreatorLog(world: WorldState): boolean {
  const log: unknown = world.creator
  return isPlainObject(log) && Array.isArray(log.records) && Number.isSafeInteger(log.nextSeq) && Number.isSafeInteger(log.since)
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
export function hasShelterOwners(world: WorldState): boolean {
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
export function hasWolves(world: WorldState): boolean {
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
export function hasPopulation(world: WorldState): boolean {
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
export function hasTraitDrift(world: WorldState): boolean {
  const on = world.config.traitDrift !== undefined
  return Object.values(world.humans).every((human) =>
    on ? isTraits(human.innate) && isTraits(human.personality) : !('innate' in human),
  )
}

/**
 * With communities off no human holds a group or a second-hand fact; with it on each held one is
 * well formed (D-104). A bad value would not throw at once, so `runsCleanly` cannot catch it.
 *
 * @param world - The unpacked world.
 * @returns True when the memories match the config.
 */
export function hasCommunities(world: WorldState): boolean {
  const on = world.config.communities !== undefined
  return Object.values(world.humans).every((human) => {
    const { group, heard } = human.memory
    const sources = Object.values(heard).map((fact) => fact.sourceId)
    if (!on) return group === undefined && sources.every((source) => source === undefined)
    if (!sources.every((source) => source === undefined || typeof source === 'string')) return false
    return group === undefined || isGroupBelief(group, human.id, world.config.mapSize)
  })
}

/**
 * Tells whether a saved group belief is well formed and leaves its holder out.
 *
 * @param value - The saved belief, of unknown shape.
 * @param selfId - The human who holds it.
 * @param mapSize - Width and height of the map in tiles.
 * @returns True when the id, ticks, home and members are valid.
 */
function isGroupBelief(value: unknown, selfId: string, mapSize: number): boolean {
  if (!isPlainObject(value)) return false
  const { id, sinceTick, home, members } = value
  if (typeof id !== 'string' || id === '' || !Number.isSafeInteger(sinceTick)) return false
  if (!isTileOnMap(home, mapSize) || !isPlainObject(members) || selfId in members) return false
  return Object.values(members).every(isMemberEntry)
}

/**
 * Tells whether a saved position is a whole tile inside the map.
 *
 * @param value - The saved position, of unknown shape.
 * @param mapSize - Width and height of the map in tiles.
 * @returns True when both coordinates are integers on the map.
 */
function isTileOnMap(value: unknown, mapSize: number): boolean {
  if (!isPlainObject(value)) return false
  return [value.x, value.y].every((n) => Number.isSafeInteger(n) && (n as number) >= 0 && (n as number) < mapSize)
}

/**
 * Tells whether a saved member entry has a whole tick and, if set, a teller id.
 *
 * @param value - The saved entry, of unknown shape.
 * @returns True when the entry is valid.
 */
function isMemberEntry(value: unknown): boolean {
  if (!isPlainObject(value) || !Number.isSafeInteger(value.tick)) return false
  return value.fromId === undefined || typeof value.fromId === 'string'
}

/**
 * Runs a copy for a few ticks and builds a snapshot, so a save that is missing fields is caught here.
 *
 * @param world - The world to probe; it is not changed.
 * @returns True when nothing threw.
 */
export function runsCleanly(world: WorldState): boolean {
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
