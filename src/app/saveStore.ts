

/** The part of IndexedDB the save code needs, so tests can pass an in-memory fake. */
export interface SaveStore {
  get(key: string): Promise<unknown>
  put(key: string, value: unknown): Promise<void>
  delete(key: string): Promise<void>
}

/** The part of `Storage` the one-time migration reads. */
export type LegacyStorage = Pick<Storage, 'getItem' | 'removeItem'>
