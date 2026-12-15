import { describe, expect, it } from 'vitest'
import { SAVE_KEY, clearSave, loadWorld, saveWorld, type SaveStorage } from '../../src/app/saveGame'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'

function fakeStorage(): SaveStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  }
}

describe('saveGame', () => {
  it('returns null when nothing is saved', () => {
    expect(loadWorld(fakeStorage())).toBeNull()
  })

  it('restores a world that continues exactly like the original', () => {
    const storage = fakeStorage()
    const original = createWorld({ seed: 5 })
    for (let i = 0; i < 300; i++) tick(original)
    expect(saveWorld(storage, original)).toBe(true)

    const loaded = loadWorld(storage)!
    expect(loaded).toEqual(original)
    for (let i = 0; i < 300; i++) {
      expect(tick(loaded).events).toEqual(tick(original).events)
    }
    expect(loaded).toEqual(original)
  })

  it('ignores corrupt, wrong-version and wrong-size saves', () => {
    const storage = fakeStorage()
    storage.setItem(SAVE_KEY, '{not json')
    expect(loadWorld(storage)).toBeNull()

    const world = createWorld({ seed: 2 })
    storage.setItem(SAVE_KEY, JSON.stringify({ ...world, version: 2 }))
    expect(loadWorld(storage)).toBeNull()

    storage.setItem(SAVE_KEY, JSON.stringify({ ...world, map: { ...world.map, tiles: [] } }))
    expect(loadWorld(storage)).toBeNull()
  })

  it('clears the save, and survives a storage that throws', () => {
    const storage = fakeStorage()
    saveWorld(storage, createWorld({ seed: 1 }))
    clearSave(storage)
    expect(loadWorld(storage)).toBeNull()

    const broken: SaveStorage = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    expect(saveWorld(broken, createWorld({ seed: 1 }))).toBe(false)
    expect(loadWorld(broken)).toBeNull()
    expect(() => clearSave(broken)).not.toThrow()
  })
})
