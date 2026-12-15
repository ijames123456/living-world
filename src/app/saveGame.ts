import { DEFAULT_CONFIG } from '../simulation/engine/config'
import type { WorldState } from '../simulation/engine/types'

export const SAVE_KEY = 'living-world:save:v1'

/** The part of `Storage` the save code needs, so tests can pass a fake. */
export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** False when the browser refuses (quota, private mode). */
export function saveWorld(storage: SaveStorage, world: WorldState): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(world))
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
    const world = JSON.parse(raw) as WorldState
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
    if (!valid) return null
    world.config = structuredClone(DEFAULT_CONFIG)
    return world
  } catch {
    return null
  }
}

export function clearSave(storage: SaveStorage): void {
  try {
    storage.removeItem(SAVE_KEY)
  } catch {
    // Nothing to clear.
  }
}
