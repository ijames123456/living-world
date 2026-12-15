import { DEFAULT_CONFIG } from '../simulation/engine/config'
import type { WorldState } from '../simulation/engine/types'
import { SimulationStore } from './store'

export const SAVE_KEY = 'living-world:save:v1'

/**
 * Raise this by one whenever the shape of `WorldState` changes (a field added,
 * removed or renamed). Older saves are then dropped instead of crashing the page.
 */
export const SAVE_SCHEMA = 2

/** Schema 1 saves have no `Memory.heard` (V2, D-053); they are upgraded, not dropped. */
const OLDEST_UPGRADABLE_SCHEMA = 1

interface SaveFile {
  schema: number
  world: WorldState
}

/** The part of `Storage` the save code needs, so tests can pass a fake. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** False when the browser refuses (quota, private mode). */
export function saveWorld(storage: SaveStorage, world: WorldState): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify({ schema: SAVE_SCHEMA, world } satisfies SaveFile))
    return true
  } catch {
    return false
  }
}

/**
 * Returns the saved world, or null when there is none or it cannot be used.
 * The current default config replaces the saved one, so balance changes apply to
 * old saves. A save from a different map size is dropped.
 */
export function loadWorld(storage: SaveStorage): WorldState | null {
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw === null) return null
    const file = JSON.parse(raw) as SaveFile | null
    if (file === null || typeof file !== 'object') return null
    if (file.schema !== SAVE_SCHEMA && file.schema !== OLDEST_UPGRADABLE_SCHEMA) return null
    const world = file.world
    if (file.schema === OLDEST_UPGRADABLE_SCHEMA) upgradeFromSchema1(world)
    const valid =
      world !== null &&
      typeof world === 'object' &&
      world.version === 1 &&
      Number.isSafeInteger(world.seed) &&
      Number.isSafeInteger(world.tick) &&
      Array.isArray(world.rng) &&
      world.rng.length === 4 &&
      world.config?.mapSize === DEFAULT_CONFIG.mapSize &&
      world.map?.tiles?.length === DEFAULT_CONFIG.mapSize ** 2 &&
      world.humans !== null &&
      typeof world.humans === 'object' &&
      world.resources !== null &&
      typeof world.resources === 'object'
    if (!valid || !runsCleanly(world)) return null
    world.config = structuredClone(DEFAULT_CONFIG)
    return world
  } catch {
    return null
  }
}

/** Adds what schema 2 needs. Leaves a shape it does not recognise alone: `runsCleanly` rejects it. */
function upgradeFromSchema1(world: WorldState): void {
  if (world === null || typeof world !== 'object') return
  if (world.humans === null || typeof world.humans !== 'object') return
  for (const human of Object.values(world.humans)) {
    if (human?.memory && typeof human.memory === 'object') human.memory.heard ??= {}
  }
}

/** Runs a copy for a few ticks and builds a snapshot, so a save that is missing fields is caught here. */
function runsCleanly(world: WorldState): boolean {
  try {
    const probe = structuredClone(world)
    probe.config = structuredClone(DEFAULT_CONFIG)
    const store = new SimulationStore(probe)
    store.runTicks(3)
    store.getSnapshot()
    return true
  } catch {
    return false
  }
}

export function clearSave(storage: SaveStorage): void {
  try {
    storage.removeItem(SAVE_KEY)
  } catch {
    // Nothing to clear.
  }
}
