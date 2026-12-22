import { afterEach, describe, expect, it, vi } from 'vitest'
import { indexedDbStore } from '../../src/app/saveGame'

/** Just enough of IndexedDB for `indexedDbStore`; `failures` opens fail before one works. */
function fakeIndexedDb(failures = 0) {
  const data = new Map<string, unknown>()
  let opens = 0
  const objectStore = {
    get: (key: string) => ({ result: data.get(key) }),
    put: (value: unknown, key: string) => {
      data.set(key, value)
      return { result: key }
    },
    delete: (key: string) => {
      data.delete(key)
      return { result: undefined }
    },
  }
  const db = {
    transaction: () => {
      const tx: { objectStore: () => typeof objectStore; oncomplete?: () => void } = { objectStore: () => objectStore }
      queueMicrotask(() => tx.oncomplete?.())
      return tx
    },
  }
  const open = () => {
    opens += 1
    const fail = opens <= failures
    const request: { result: typeof db; error: null; onsuccess?: () => void; onerror?: () => void } = {
      result: db,
      error: null,
    }
    queueMicrotask(() => (fail ? request.onerror?.() : request.onsuccess?.()))
    return request
  }
  return { factory: { open }, opens: () => opens }
}

describe('indexedDbStore', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('puts, gets and deletes a value over one connection', async () => {
    const fake = fakeIndexedDb()
    vi.stubGlobal('indexedDB', fake.factory)
    const store = indexedDbStore()
    await store.put('a', 1)
    expect(await store.get('a')).toBe(1)
    await store.delete('a')
    expect(await store.get('a')).toBeUndefined()
    expect(fake.opens()).toBe(1)
  })

  it('opens again after a failed open', async () => {
    const fake = fakeIndexedDb(1)
    vi.stubGlobal('indexedDB', fake.factory)
    const store = indexedDbStore()
    await expect(store.get('a')).rejects.toThrow('could not be opened')
    await expect(store.get('a')).resolves.toBeUndefined()
    expect(fake.opens()).toBe(2)
  })

  it('rejects without IndexedDB', async () => {
    vi.stubGlobal('indexedDB', undefined)
    await expect(indexedDbStore().get('a')).rejects.toThrow('not available')
  })
})
