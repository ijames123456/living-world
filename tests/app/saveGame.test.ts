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

  it('upgrades a schema 1 save instead of dropping it, and drops schema 0', () => {
    const storage = fakeStorage()
    const world = createWorld({ seed: 6 })
    for (let i = 0; i < 100; i++) tick(world)
    const old = structuredClone(world)
    for (const human of Object.values(old.humans)) delete (human.memory as Partial<typeof human.memory>).heard
    storage.setItem(SAVE_KEY, JSON.stringify({ schema: 1, world: old }))

    const loaded = loadWorld(storage)!
    expect(loaded).not.toBeNull()
    for (const human of Object.values(loaded.humans)) expect(human.memory.heard).toEqual({})
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)

    storage.setItem(SAVE_KEY, JSON.stringify({ schema: 0, world: old }))
    expect(loadWorld(storage)).toBeNull()
  })

  it('keeps heard facts through a save and load', () => {
    const storage = fakeStorage()
    const world = createWorld({ seed: 7 })
    const human = Object.values(world.humans)[0]!
    human.memory.heard['water:3,4'] = {
      kind: 'water',
      pos: { x: 3, y: 4 },
      fromId: 'someone',
      heardTick: 5,
      seenTick: 5,
      confidence: 0.6,
    }
    saveWorld(storage, world)
    expect(loadWorld(storage)!.humans[human.id]!.memory.heard).toEqual(human.memory.heard)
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
