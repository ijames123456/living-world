import type { WorldState } from '../simulation/engine/types'
import { restoreWorld } from './restoreWorld'
import { saveFile } from './saveSchema'
import type { LegacyStorage, SaveStore } from './saveStore'

export { indexedDbStore } from './indexedDbStore'
export { restoreWorld } from './restoreWorld'
export { SAVE_SCHEMA, type SaveFile } from './saveSchema'
export type { LegacyStorage, SaveStore } from './saveStore'

/** Where the autosave lives inside the store. */
export const SAVE_RECORD = 'current'

/** Key used by the old localStorage save; read once to migrate, then removed. */
export const LEGACY_SAVE_KEY = 'living-world:save:v1'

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
