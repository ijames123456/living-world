import { describe, expect, it } from 'vitest'
import { SAVE_KEY, SAVE_SCHEMA, clearSave, loadWorld, saveWorld, type SaveStorage } from '../../src/app/saveGame'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human } from '../../src/simulation/engine/types'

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

  it('drops a save from another schema or with missing human fields', () => {
    const storage = fakeStorage()
    const world = createWorld({ seed: 4 })
    storage.setItem(SAVE_KEY, JSON.stringify({ schema: SAVE_SCHEMA + 1, world }))
    expect(loadWorld(storage)).toBeNull()

    const broken = structuredClone(world)
    delete (Object.values(broken.humans)[0] as Partial<Human>).needs
    storage.setItem(SAVE_KEY, JSON.stringify({ schema: SAVE_SCHEMA, world: broken }))
    expect(loadWorld(storage)).toBeNull()

    saveWorld(storage, world)
    expect(loadWorld(storage)).not.toBeNull()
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
