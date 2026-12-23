import type { SaveStore } from './saveStore'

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
