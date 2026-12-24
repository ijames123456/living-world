import { describe, expect, it } from 'vitest'
import {
  LEGACY_SAVE_KEY,
  SAVE_RECORD,
  SAVE_SCHEMA,
  clearSave,
  createSaver,
  exportWorld,
  importWorld,
  loadWorld,
  migrateLegacySave,
  restoreWorld,
  saveWorld,
  type LegacyStorage,
  type SaveStore,
} from '../../src/app/saveGame'
import { toSimConfig, normalizeOptions } from '../../src/app/newGameOptions'
import { DEFAULT_CONFIG, hasStartingShelter, POPULATION_CONFIG, SHELTER_ACCESS_CONFIG, WOLF_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, LifeRecord, Shelter, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { baseRegion } from '../../src/simulation/world/base'
import { footprintOf } from '../../src/simulation/world/shelters'

/** In-memory store. Like IndexedDB it keeps a structured clone, not the object it was given. */
function fakeStore(): SaveStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async (key) => data.get(key),
    put: async (key, value) => {
      data.set(key, structuredClone(value))
    },
    delete: async (key) => {
      data.delete(key)
    },
  }
}

const brokenStore: SaveStore = {
  get: () => Promise.reject(new Error('denied')),
  put: () => Promise.reject(new Error('quota')),
  delete: () => Promise.reject(new Error('denied')),
}

describe('saveGame', () => {
  it('returns null when nothing is saved', async () => {
    expect(await loadWorld(fakeStore())).toBeNull()
  })

  it('restores a world that continues exactly like the original', async () => {
    const store = fakeStore()
    const original = createWorld({ seed: 5 })
    for (let i = 0; i < 300; i++) tick(original)
    expect(await saveWorld(store, original)).toBe(true)

    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(original)
    for (let i = 0; i < 300; i++) {
      expect(tick(loaded).events).toEqual(tick(original).events)
    }
    expect(loaded).toEqual(original)
  })

  it('keeps the config a world was made with, instead of the defaults', async () => {
    const store = fakeStore()
    const options = normalizeOptions({ seed: 3, humanCount: 12, lakeCount: 6, groveCount: 24, foodRegrowTicks: 720 })
    const world = createWorld({ seed: options.seed, sim: toSimConfig(options) })
    await saveWorld(store, world)

    const loaded = (await loadWorld(store))!
    expect(loaded.config.humanCount).toBe(12)
    expect(loaded.config.lake.count).toBe(6)
    expect(loaded.config.foodRegrowTicks).toBe(720)
    expect(loaded).toEqual(world)
  })

  it('fills in config keys a save lacks from the defaults', async () => {
    const world = createWorld({ seed: 8 })
    const old = structuredClone(world) as unknown as { config: Record<string, unknown> }
    delete old.config.foodRegrowTicks
    delete (old.config.social as Record<string, unknown>).busyPenalty
    const loaded = restoreWorld({ schema: SAVE_SCHEMA, world: old })!
    expect(loaded.config.foodRegrowTicks).toBe(DEFAULT_CONFIG.foodRegrowTicks)
    expect(loaded.config.social.busyPenalty).toBe(DEFAULT_CONFIG.social.busyPenalty)
    expect(loaded.config.humanCount).toBe(world.config.humanCount)
  })

  it('resets knowledge config in a save older than schema 3, and keeps it from schema 3 on', () => {
    const off = () => {
      const old = structuredClone(createWorld({ seed: 9 }))
      old.config.social.knowledge = { ...old.config.social.knowledge, enabled: false, heardCapacity: 1 }
      return old
    }
    expect(restoreWorld({ schema: 2, world: off() })!.config.social.knowledge).toEqual(DEFAULT_CONFIG.social.knowledge)
    expect(restoreWorld({ schema: 1, world: off() })!.config.social.knowledge).toEqual(DEFAULT_CONFIG.social.knowledge)
    const kept = restoreWorld({ schema: SAVE_SCHEMA, world: off() })!
    expect(kept.config.social.knowledge.enabled).toBe(false)
    expect(kept.config.social.knowledge.heardCapacity).toBe(1)
    expect(restoreWorld({ schema: 2.5, world: off() })).toBeNull()
    expect(restoreWorld({ schema: '2', world: off() })).toBeNull()
  })

  it('ignores corrupt, wrong-version and wrong-size saves', async () => {
    const store = fakeStore()
    store.data.set(SAVE_RECORD, 'not a record')
    expect(await loadWorld(store)).toBeNull()

    const world = createWorld({ seed: 2 })
    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA, world: { ...world, version: 2 } })
    expect(await loadWorld(store)).toBeNull()

    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA, world: { ...world, map: { ...world.map, tiles: [] } } })
    expect(await loadWorld(store)).toBeNull()
  })

  it('drops a save from another schema or with missing human fields', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4 })
    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA + 1, world })
    expect(await loadWorld(store)).toBeNull()

    const broken = structuredClone(world)
    delete (Object.values(broken.humans)[0] as Partial<Human>).needs
    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA, world: broken })
    expect(await loadWorld(store)).toBeNull()

    await saveWorld(store, world)
    expect(await loadWorld(store)).not.toBeNull()
  })

  it('upgrades a schema 1 save instead of dropping it, and drops schema 0', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 6 })
    for (let i = 0; i < 100; i++) tick(world)
    const old = structuredClone(world)
    for (const human of Object.values(old.humans)) delete (human.memory as Partial<typeof human.memory>).heard
    store.data.set(SAVE_RECORD, { schema: 1, world: old })

    const loaded = (await loadWorld(store))!
    expect(loaded).not.toBeNull()
    for (const human of Object.values(loaded.humans)) expect(human.memory.heard).toEqual({})
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)

    store.data.set(SAVE_RECORD, { schema: 0, world: old })
    expect(await loadWorld(store)).toBeNull()
  })

  it('gives a schema 3 save empty wood inventories and no wood tree resources (T-030a, D-073)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 12 })
    for (let i = 0; i < 100; i++) tick(world)
    // A save from before wood: no trees, no inventory.wood, no wood config.
    const old = structuredClone(world)
    for (const human of Object.values(old.humans)) {
      delete (human.inventory as Partial<Human['inventory']>).wood
    }
    delete (old.config as unknown as Record<string, unknown>).woodPerTree
    store.data.set(SAVE_RECORD, { schema: 3, world: old })

    const loaded = (await loadWorld(store))!
    expect(loaded).not.toBeNull()
    expect(loaded.config.woodPerTree).toBe(DEFAULT_CONFIG.woodPerTree)
    expect(loaded.resources).toEqual(world.resources)
    for (const human of Object.values(loaded.humans)) expect(human.inventory.wood).toBe(0)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
    for (const [id, human] of Object.entries(loaded.humans)) {
      expect(human.position).toEqual(world.humans[id]!.position)
      expect(human.needs).toEqual(world.humans[id]!.needs)
    }
  })

  it('keeps the cap of 30 in a world saved before the New Game cap of 50 (D-111)', async () => {
    const store = fakeStore()
    const sim = toSimConfig(normalizeOptions({ seed: 3 }))
    sim.population = structuredClone(POPULATION_CONFIG)

    expect(await saveWorld(store, createWorld({ seed: 3, sim }))).toBe(true)

    expect((await loadWorld(store))!.config.population!.maxPopulation).toBe(30)
  })

  it('keeps built shelters, full-shelter memory and a build in progress (T-030b)', async () => {
    const store = fakeStore()
    const sim = structuredClone(DEFAULT_CONFIG)
    sim.humanCount = 30
    const world = createWorld({ seed: 2, sim })
    // Seed 2 with 30 humans finishes a new shelter at tick 338.
    for (let i = 0; i < 400; i++) tick(world)
    expect(Object.keys(world.structures).length).toBeGreaterThan(1)
    const remembersFull = Object.values(world.humans).some((human) =>
      Object.values(human.memory.places).some((place) => place.fullSeenTick !== undefined),
    )
    expect(remembersFull).toBe(true)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(world)
    for (let i = 0; i < 100; i++) expect(tick(loaded).events).toEqual(tick(world).events)
    expect(loaded).toEqual(world)
  })

  it('loads a save made before T-030c as a world with a starting shelter', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 6 })
    for (let i = 0; i < 100; i++) tick(world)
    // Saves before T-030c have no `startingShelter` key: absent means true.
    expect('startingShelter' in world.config).toBe(false)
    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA, world: structuredClone(world) })
    const loaded = (await loadWorld(store))!
    expect(hasStartingShelter(loaded.config)).toBe(true)
    expect(Object.keys(loaded.structures)).toEqual(['shelter-1'])
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('loads a schema 5 save and drops a save with a bad startingShelter (T-030c review)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 6 })
    store.data.set(SAVE_RECORD, { schema: 5, world: structuredClone(world) })
    expect(await loadWorld(store)).toEqual(world)
    const bad = structuredClone(world) as unknown as { config: Record<string, unknown> }
    bad.config.startingShelter = 'yes'
    store.data.set(SAVE_RECORD, { schema: SAVE_SCHEMA, world: bad })
    expect(await loadWorld(store)).toBeNull()
  })

  it('keeps a New Game world without a starting shelter through a save and load (T-030c)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4, sim: toSimConfig(normalizeOptions({ seed: 4 })) })
    for (let i = 0; i < 200; i++) tick(world)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded.config.startingShelter).toBe(false)
    expect(loaded).toEqual(world)
    for (let i = 0; i < 100; i++) expect(tick(loaded).events).toEqual(tick(world).events)
    expect(loaded).toEqual(world)
  })

  /**
   * A schema 10 save of `world` (D-061): wood tree resources `tree-1` and `tree-2`, which the
   * first human remembers and walks to with 2 wood in hand, and the old tree config keys.
   */
  function schema10Save(world: WorldState): WorldState {
    const old = structuredClone(world) as unknown as {
      resources: Record<string, unknown>
      config: Record<string, unknown>
      humans: Record<string, Human>
    }
    old.resources['tree-1'] = { id: 'tree-1', kind: 'tree', pos: { x: 3, y: 4 }, amount: 2, capacity: 3, regrowProgress: 7 }
    old.resources['tree-2'] = { id: 'tree-2', kind: 'tree', pos: { x: 5, y: 4 }, amount: 0, capacity: 3, regrowProgress: 0 }
    Object.assign(old.config, { treeCount: 60, treeNearCount: 8, treeNearDistance: 28, woodCapacity: 3, woodRegrowTicks: 1440 })
    delete old.config.woodPerTree
    const human = Object.values(old.humans)[0]!
    const places = human.memory.places as Record<string, unknown>
    places['tree-1'] = { kind: 'tree', pos: { x: 3, y: 4 }, lastSeenTick: 50, lastKnownAmount: 2 }
    places['tree-2'] = { kind: 'tree', pos: { x: 5, y: 4 }, lastSeenTick: 50, lastKnownAmount: 0 }
    human.memory.experiences.push({ tick: 50, type: 'found_empty', placeId: 'tree-2' })
    human.inventory.wood = 2
    human.activity = { ...idle(world.tick), kind: 'gather_wood', target: { x: 3, y: 4 }, targetId: 'tree-1', path: [{ x: 3, y: 4 }] }
    return old as unknown as WorldState
  }

  it('upgrades a schema 10 save to choppable tree tiles (D-073)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 10 })
    for (let i = 0; i < 100; i++) tick(world)
    store.data.set(SAVE_RECORD, { schema: 10, world: schema10Save(world) })

    const loaded = (await loadWorld(store))!
    expect(loaded).not.toBeNull()
    const human = Object.values(loaded.humans)[0]!
    expect(human.activity).toEqual(idle(world.tick))
    expect(human.inventory.wood).toBe(2)
    // The old experience stays; the Inspector still names it a tree by its id.
    expect(human.memory.experiences.at(-1)).toEqual({ tick: 50, type: 'found_empty', placeId: 'tree-2' })
    for (const key of ['treeCount', 'treeNearCount', 'treeNearDistance', 'woodCapacity', 'woodRegrowTicks']) {
      expect(key in loaded.config).toBe(false)
    }
    expect(loaded.config).toEqual(world.config)
    // Apart from that human, it is the world before the wood trees were added.
    const expected = structuredClone(world)
    const first = Object.values(expected.humans)[0]!
    first.activity = idle(world.tick)
    first.inventory.wood = 2
    first.memory.experiences.push({ tick: 50, type: 'found_empty', placeId: 'tree-2' })
    expect(loaded).toEqual(expected)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(expected).events)
    expect(loaded).toEqual(expected)
  })

  it('upgrades a schema 3 save that somehow holds wood trees in the same way', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 10 })
    store.data.set(SAVE_RECORD, { schema: 3, world: schema10Save(world) })
    const loaded = (await loadWorld(store))!
    expect(Object.values(loaded.resources).some((r) => (r.kind as string) === 'tree')).toBe(false)
    expect(Object.values(loaded.humans)[0]!.activity.kind).toBe('idle')
  })

  it('keeps felled trees and partly chopped ones through a save and load (D-073)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 5, sim: toSimConfig(normalizeOptions({ seed: 5 })) })
    const start = world.map.tiles.slice()
    // Run until a tree has been felled and another is partly chopped.
    for (let i = 0; i < 6000; i++) {
      tick(world)
      const felled = start.some((tile, index) => tile === 'tree' && world.map.tiles[index] === 'grass')
      if (felled && Object.keys(world.treeWood ?? {}).length > 0) break
    }
    expect(start.some((tile, index) => tile === 'tree' && world.map.tiles[index] === 'grass')).toBe(true)
    expect(Object.keys(world.treeWood ?? {}).length).toBeGreaterThan(0)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(world)
    for (let i = 0; i < 300; i++) expect(tick(loaded).events).toEqual(tick(world).events)
    expect(loaded).toEqual(world)
  })

  it('upgrades a schema 4 save: build config keys take the defaults (T-030b)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 9 })
    for (let i = 0; i < 100; i++) tick(world)
    const old = structuredClone(world)
    const config = old.config as unknown as Record<string, Record<string, unknown>>
    delete config.maxShelters
    delete config.shelterCapacity
    delete config.actions!.buildWoodCost
    delete config.actions!.buildWorkTicks
    delete config.ai!.buildBelowEnergy
    delete config.ai!.buildSiteRadius
    delete config.ai!.fullShelterRecheckTicks
    store.data.set(SAVE_RECORD, { schema: 4, world: old })
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('drops a save whose wood inventory cannot hold the cost of a shelter (T-030b review)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 9 })
    world.config.actions.woodInventoryCapacity = world.config.actions.buildWoodCost - 1
    store.data.set(SAVE_RECORD, { schema: 5, world })
    expect(await loadWorld(store)).toBeNull()
  })

  it('keeps heard facts through a save and load', async () => {
    const store = fakeStore()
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
    await saveWorld(store, world)
    expect((await loadWorld(store))!.humans[human.id]!.memory.heard).toEqual(human.memory.heard)
  })

  it('clears the save, and survives a store that rejects', async () => {
    const store = fakeStore()
    await saveWorld(store, createWorld({ seed: 1 }))
    await clearSave(store)
    expect(await loadWorld(store)).toBeNull()

    expect(await saveWorld(brokenStore, createWorld({ seed: 1 }))).toBe(false)
    expect(await loadWorld(brokenStore)).toBeNull()
    await expect(clearSave(brokenStore)).resolves.toBeUndefined()
  })

  it('writes in order, so the last world saved is the one kept', async () => {
    const store = fakeStore()
    const slow: SaveStore = {
      ...store,
      put: async (key, value) => {
        await new Promise((resolve) => setTimeout(resolve, 20))
        await store.put(key, value)
      },
    }
    const saver = createSaver(slow)
    void saver.save(createWorld({ seed: 11 }))
    await saver.save(createWorld({ seed: 12 }))
    expect((await loadWorld(store))!.seed).toBe(12)
  })

  it('round-trips a world through an exported file', async () => {
    const world = createWorld({ seed: 9 })
    for (let i = 0; i < 100; i++) tick(world)
    const file = await exportWorld(world)
    expect(await importWorld(file)).toEqual(world)
    expect(await importWorld(new Blob(['plain text']))).toBeNull()
  })

  it.each([1, 3, 6, 10, 11, 12])('gives a schema %i save an empty Creator log that starts at the load tick (D-078)', (schema) => {
    const world = createWorld({ seed: 6 })
    for (let i = 0; i < 100; i++) tick(world)
    const old = structuredClone(world) as Partial<WorldState>
    delete old.creator

    const loaded = restoreWorld({ schema, world: old })!
    expect(loaded.creator).toEqual({ records: [], nextSeq: 1, since: 100 })
    for (let i = 0; i < 3; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('loads a schema 12 save of a joined New Game world with an empty Creator log (D-075, D-078)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4, sim: toSimConfig(normalizeOptions({ seed: 4 })) })
    for (let i = 0; i < 50; i++) tick(world)
    const old = structuredClone(world) as Partial<WorldState>
    delete old.creator
    store.data.set(SAVE_RECORD, { schema: 12, world: old })

    const loaded = (await loadWorld(store))!
    expect(loaded.creator).toEqual({ records: [], nextSeq: 1, since: 50 })
    expect(loaded.config.wrap).toBe(true)
    expect(loaded.map.wrap).toBe(true)
    expect(loaded).toEqual({ ...world, creator: { records: [], nextSeq: 1, since: 50 } })
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('keeps the Creator log through a save and load (D-078)', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 6 })
    const humanId = Object.keys(world.humans)[0]!
    tick(world, [{ type: 'set_need', humanId, need: 'thirst', value: 40 }])
    expect(world.creator.records).toHaveLength(1)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(world)
    expect(loaded.creator.since).toBe(0)
  })

  it.each([
    ['missing', undefined],
    ['not an object', 'log'],
    ['without records', { nextSeq: 1, since: 0 }],
    ['with a text nextSeq', { records: [], nextSeq: '1', since: 0 }],
    ['without since', { records: [], nextSeq: 1 }],
  ])('drops a schema 13 save whose Creator log is %s (D-078)', (_, creator) => {
    const world = createWorld({ seed: 6 })
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: { ...world, creator } })).toBeNull()
  })

  describe('migrating the old localStorage save', () => {
    function legacyStorage(initial: string | null): LegacyStorage & { value: string | null } {
      const storage = {
        value: initial,
        getItem: () => storage.value,
        removeItem: () => {
          storage.value = null
        },
      }
      return storage
    }

    it('copies it into the store and removes the old key', async () => {
      const world = createWorld({ seed: 13 })
      const legacy = legacyStorage(JSON.stringify({ schema: SAVE_SCHEMA, world }))
      const store = fakeStore()
      await migrateLegacySave(legacy, store)
      expect(legacy.value).toBeNull()
      expect(await loadWorld(store)).toEqual(world)
      expect(LEGACY_SAVE_KEY).toBe('living-world:save:v1')
    })

    it('never overwrites a save the store already has', async () => {
      const store = fakeStore()
      await saveWorld(store, createWorld({ seed: 14 }))
      const legacy = legacyStorage(JSON.stringify({ schema: SAVE_SCHEMA, world: createWorld({ seed: 15 }) }))
      await migrateLegacySave(legacy, store)
      expect((await loadWorld(store))!.seed).toBe(14)
    })

    it('leaves the old save in place when the store refuses', async () => {
      const legacy = legacyStorage(JSON.stringify({ schema: SAVE_SCHEMA, world: createWorld({ seed: 16 }) }))
      await migrateLegacySave(legacy, brokenStore)
      expect(legacy.value).not.toBeNull()
    })
  })
})

describe('joined map in saves (D-075)', () => {
  it('loads a schema 11 save with hard edges: no wrap key in the config or on the map', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 9 })
    for (let i = 0; i < 50; i++) tick(world)
    const old = structuredClone(world) as unknown as { config: Record<string, unknown>; map: Record<string, unknown> }
    delete old.config.wrap
    delete old.map.wrap
    store.data.set(SAVE_RECORD, { schema: 11, world: old })
    const loaded = (await loadWorld(store))!
    expect(loaded.config.wrap).toBe(false)
    expect(loaded.map.wrap).toBe(false)
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('keeps a New Game world joined through a save and load', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4, sim: toSimConfig(normalizeOptions({ seed: 4 })) })
    expect(world.map.wrap).toBe(true)
    for (let i = 0; i < 50; i++) tick(world)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('takes the map wrap from the config and drops a save with a bad wrap', () => {
    const world = createWorld({ seed: 9 })
    const mismatched = structuredClone(world)
    mismatched.map.wrap = true
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: mismatched })!.map.wrap).toBe(false)
    const bad = structuredClone(world) as unknown as { config: Record<string, unknown> }
    bad.config.wrap = 'yes'
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: bad })).toBeNull()
  })
})

describe('solid shelters in saves (D-080)', () => {
  it('loads a schema 12 save with shelters not solid: no flag, no structure tiles', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 9 })
    for (let i = 0; i < 50; i++) tick(world)
    store.data.set(SAVE_RECORD, { schema: 12, world: structuredClone(world) })
    const loaded = (await loadWorld(store))!
    expect(loaded.config.solidShelters).toBeUndefined()
    expect(loaded.map.tiles).not.toContain('structure')
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('keeps solid shelters through a save and load', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4, sim: { ...structuredClone(DEFAULT_CONFIG), solidShelters: true } })
    expect(world.map.tiles).toContain('structure')
    for (let i = 0; i < 50; i++) tick(world)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded.config.solidShelters).toBe(true)
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('drops a save whose solidShelters is not a boolean', () => {
    const bad = structuredClone(createWorld({ seed: 9 })) as unknown as { config: Record<string, unknown> }
    bad.config.solidShelters = 'yes'
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: bad })).toBeNull()
  })
})

describe('base region with solid shelters in saves (D-080)', () => {
  it('keeps the region of a world whose starting shelter is solid', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 4, sim: { ...structuredClone(DEFAULT_CONFIG), solidShelters: true } })
    const region = baseRegion(world)
    expect(region.filter(Boolean).length).toBeGreaterThan(100)
    expect(await saveWorld(store, world)).toBe(true)
    expect(baseRegion((await loadWorld(store))!)).toEqual(region)
  })

  it('answers the same live and reloaded after walls are raised over the map centre', async () => {
    const store = fakeStore()
    const sim = { ...toSimConfig(normalizeOptions({ seed: 3 })), startingShelter: false, solidShelters: true }
    const world = createWorld({ seed: 3, sim })
    const centre = { x: Math.floor(world.map.width / 2), y: Math.floor(world.map.height / 2) }
    const site = { x: centre.x - 1, y: centre.y - 1 }
    // Open ground for the site and its ring, so the build cannot be refused.
    for (let y = site.y - 1; y <= site.y + sim.shelterSize; y++) {
      for (let x = site.x - 1; x <= site.x + sim.shelterSize; x++) world.map.tiles[y * world.map.width + x] = 'grass'
    }
    for (const [id, resource] of Object.entries(world.resources)) {
      const near = Math.abs(resource.pos.x - centre.x) <= 3 && Math.abs(resource.pos.y - centre.y) <= 3
      if (near) delete world.resources[id]
    }
    // Cached before the walls go up: a build must drop it.
    const before = baseRegion(world)
    const builder = Object.values(world.humans)[0]!
    builder.position = { x: site.x + 1, y: site.y + sim.shelterSize }
    builder.needs = { hunger: 100, thirst: 100, energy: 100, social: 100 }
    builder.inventory.wood = sim.actions.buildWoodCost
    builder.activity = { ...idle(world.tick), kind: 'build', target: { ...site } }
    for (let i = 0; i < sim.actions.buildWorkTicks; i++) tick(world)
    const built = Object.values(world.structures)[0]!
    expect(built.pos).toEqual(site)

    const live = baseRegion(world)
    const walls = new Set(footprintOf(world.map, built))
    // The walls leave the region and nothing else does; a tree felled meanwhile may add to it.
    expect([...walls].some((index) => live[index])).toBe(false)
    expect(before.every((reached, index) => !reached || walls.has(index) || live[index])).toBe(true)
    expect(await saveWorld(store, world)).toBe(true)
    expect(baseRegion((await loadWorld(store))!)).toEqual(live)
  })
})

describe('one human per work tile in saves (D-080, T-042 P5)', () => {
  it('loads a schema 14 save with work tiles not exclusive', async () => {
    const store = fakeStore()
    const world = createWorld({ seed: 9, sim: { ...structuredClone(DEFAULT_CONFIG), solidShelters: true } })
    for (let i = 0; i < 50; i++) tick(world)
    store.data.set(SAVE_RECORD, { schema: 14, world: structuredClone(world) })
    const loaded = (await loadWorld(store))!
    expect(loaded.config.exclusiveSpots).toBeUndefined()
    expect(loaded).toEqual(world)
    for (let i = 0; i < 50; i++) expect(tick(loaded).events).toEqual(tick(world).events)
  })

  it('keeps exclusive work tiles through a save and load, with the same result after', async () => {
    const store = fakeStore()
    const sim = { ...structuredClone(DEFAULT_CONFIG), solidShelters: true, exclusiveSpots: true, humanCount: 12 }
    const world = createWorld({ seed: 4, sim })
    for (let i = 0; i < 300; i++) tick(world)
    expect(await saveWorld(store, world)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded.config.exclusiveSpots).toBe(true)
    expect(loaded).toEqual(world)
    for (let i = 0; i < 300; i++) expect(tick(loaded).events).toEqual(tick(world).events)
    expect(loaded).toEqual(world)
  })

  it('drops a save whose exclusiveSpots is not a boolean', () => {
    const bad = structuredClone(createWorld({ seed: 9 })) as unknown as { config: Record<string, unknown> }
    bad.config.exclusiveSpots = 1
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: bad })).toBeNull()
  })
})

describe('population save data (T-043 C1)', () => {
  const world = () => createWorld({ seed: 4, sim: toSimConfig(normalizeOptions({ seed: 4 })) })

  it('keeps sex, age and records through a save and load', async () => {
    const store = fakeStore()
    const saved = world()
    expect(await saveWorld(store, saved)).toBe(true)
    expect(await loadWorld(store)).toEqual(saved)
  })

  it('loads a schema 17 save, which has no population', () => {
    const old = createWorld({ seed: 4 })
    expect(restoreWorld({ schema: 17, world: structuredClone(old) })).toEqual(old)
  })

  it('drops a population world with missing or malformed data', () => {
    const load = (damage: (bad: WorldState) => void) => {
      const bad = world()
      damage(bad)
      return restoreWorld({ schema: SAVE_SCHEMA, world: bad })
    }
    expect(load(() => undefined)).not.toBeNull()
    expect(load((bad) => delete bad.population)).toBeNull()
    expect(load((bad) => delete Object.values(bad.humans)[0]!.life)).toBeNull()
    expect(load((bad) => (Object.values(bad.humans)[0]!.life!.hp = Number.NaN))).toBeNull()
    expect(load((bad) => (bad.population!.records = {}))).toBeNull()
  })

  it('checks the records of the dead both ways (T-043 C3a)', () => {
    const load = (damage: (bad: WorldState) => void) => {
      const bad = world()
      damage(bad)
      return restoreWorld({ schema: SAVE_SCHEMA, world: bad })
    }
    const closed = (record: LifeRecord) => Object.assign(record, { diedTick: 10, cause: 'hunger' as const })
    // A closed record of a human who is gone is fine.
    expect(load((bad) => {
      const id = Object.keys(bad.humans)[0]!
      delete bad.humans[id]
      closed(bad.population!.records[id]!)
    })).not.toBeNull()
    // An open record with no human, a closed record of a living human, a bad cause: not fine.
    expect(load((bad) => delete bad.humans[Object.keys(bad.humans)[0]!])).toBeNull()
    expect(load((bad) => closed(bad.population!.records[Object.keys(bad.humans)[0]!]!))).toBeNull()
    expect(load((bad) => Object.assign(bad.population!.records[Object.keys(bad.humans)[0]!]!, { diedTick: 5, cause: 'x' }))).toBeNull()
    expect(load((bad) => (Object.values(bad.humans)[0]!.life!.lastHarm = 'x' as 'wolf'))).toBeNull()
  })
})

describe('wolf save data (T-043 C4)', () => {
  const world = (ticks = 0) => {
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    sim.wolves = structuredClone(WOLF_CONFIG)
    const made = createWorld({ seed: 4, sim })
    for (let i = 0; i < ticks; i++) tick(made)
    return made
  }
  const load = (damage: (bad: WorldState) => void) => {
    const bad = world()
    damage(bad)
    return restoreWorld({ schema: SAVE_SCHEMA, world: bad })
  }

  it('keeps wolves, their stream and the last bite through a save and load', async () => {
    const store = fakeStore()
    const saved = world(20)
    Object.values(saved.humans)[0]!.life!.lastAttackedTick = 12
    saved.wolves!['wolf-1']!.satedUntil = 700
    expect(await saveWorld(store, saved)).toBe(true)
    expect(await loadWorld(store)).toEqual(saved)
  })

  it('a schema 18 New Game save loads with no wolves and stays wolf-free', () => {
    // A schema 18 New Game world: population on, no wolf config.
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    delete sim.wolves
    const old = createWorld({ seed: 4, sim })
    const loaded = restoreWorld({ schema: 18, world: structuredClone(old) })!
    expect(loaded).toEqual(old)
    for (let i = 0; i < 10; i++) tick(loaded)
    expect('wolves' in loaded).toBe(false)
    expect('wolfRng' in loaded).toBe(false)
    expect(loaded.config.wolves).toBeUndefined()
  })

  it('drops a world with missing or malformed wolf data', () => {
    expect(load(() => undefined)).not.toBeNull()
    expect(load((bad) => (bad.wolves!['wolf-1']!.pos = { x: -1, y: 0 }))).toBeNull()
    expect(load((bad) => (bad.wolves!['wolf-1']!.pos = { x: 0.5, y: 0 }))).toBeNull()
    expect(load((bad) => (bad.wolves!['wolf-1']!.pos = { x: 0, y: bad.config.mapSize }))).toBeNull()
    expect(load((bad) => (bad.wolves!['wolf-1']!.id = 'wolf-9'))).toBeNull()
    expect(load((bad) => (bad.wolves!['wolf-1']!.satedUntil = Number.NaN))).toBeNull()
    expect(load((bad) => delete bad.wolfRng)).toBeNull()
    expect(load((bad) => delete bad.wolves)).toBeNull()
    // Wolves with no wolf config, and a wolf config with no population.
    expect(load((bad) => delete bad.config.wolves)).toBeNull()
    expect(load((bad) => {
      delete bad.config.population
      delete bad.population
      for (const human of Object.values(bad.humans)) delete human.life
    })).toBeNull()
    expect(load((bad) => (Object.values(bad.humans)[0]!.life!.lastAttackedTick = '5' as unknown as number))).toBeNull()
  })
})

describe('shelter owners (SHELTER_ACCESS.md PR 1, schema 20)', () => {
  function world(withFeature = false, ticks = 5): WorldState {
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    delete sim.wolves
    if (withFeature) sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
    const made = createWorld({ seed: 4, sim })
    for (let i = 0; i < ticks; i++) tick(made)
    return made
  }
  const withShelter = (made: WorldState, builderId: string | null) => {
    made.structures['shelter-90'] = { id: 'shelter-90', kind: 'shelter', pos: { x: 3, y: 3 }, size: 3, builderId, level: 0 }
  }
  const load = (made: WorldState, damage: (bad: WorldState) => void) => {
    const bad = structuredClone(made)
    damage(bad)
    return restoreWorld({ schema: SAVE_SCHEMA, world: bad })
  }

  it('is at least schema 20', () => {
    expect(SAVE_SCHEMA).toBeGreaterThanOrEqual(20)
  })

  it('gives a schema 19 shelter no owner and level 0, so it stays open', () => {
    const old = createWorld({ seed: 4 })
    for (const structure of Object.values(old.structures)) {
      delete (structure as Partial<typeof structure>).builderId
      delete (structure as Partial<typeof structure>).level
    }
    const loaded = restoreWorld({ schema: 19, world: structuredClone(old) })!
    expect(loaded).not.toBeNull()
    for (const structure of Object.values(loaded.structures)) expect(structure).toMatchObject({ builderId: null, level: 0 })
    for (let i = 0; i < 10; i++) tick(loaded)
    expect(loaded.config.shelterAccess).toBeUndefined()
  })

  it('keeps an owner and the feature through a save and load, and goes on tick for tick', async () => {
    const store = fakeStore()
    const saved = world(true)
    const builder = Object.keys(saved.humans)[0]!
    withShelter(saved, builder)
    expect(await saveWorld(store, saved)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(saved)
    expect(loaded.structures['shelter-90']).toMatchObject({ builderId: builder, level: 0 })
    for (let i = 0; i < 30; i++) {
      tick(saved)
      tick(loaded)
    }
    expect(loaded).toEqual(saved)
  })

  it('drops a shelter with a bad builderId or level', () => {
    const made = world()
    withShelter(made, null)
    expect(load(made, () => undefined)).not.toBeNull()
    expect(load(made, (bad) => ((bad.structures['shelter-90'] as { builderId: unknown }).builderId = 5))).toBeNull()
    expect(load(made, (bad) => ((bad.structures['shelter-90'] as { builderId: unknown }).builderId = undefined))).toBeNull()
    expect(load(made, (bad) => (bad.structures['shelter-90']!.level = -1))).toBeNull()
    expect(load(made, (bad) => (bad.structures['shelter-90']!.level = 0.5))).toBeNull()
  })

  it('with the feature on, drops an owner that has no life record', () => {
    const made = world(true)
    withShelter(made, 'human-ghost')
    expect(load(made, () => undefined)).toBeNull()
    withShelter(made, Object.keys(made.humans)[0]!)
    expect(load(made, () => undefined)).not.toBeNull()
  })

  it('a schema 18 save still loads', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    delete sim.wolves
    const old = createWorld({ seed: 4, sim })
    for (const structure of Object.values(old.structures)) {
      delete (structure as Partial<typeof structure>).builderId
      delete (structure as Partial<typeof structure>).level
    }
    expect(restoreWorld({ schema: 18, world: structuredClone(old) })).not.toBeNull()
  })
})

describe('shelter requests (SHELTER_ACCESS.md PR 2, schema 21)', () => {
  function world(ticks = 5): WorldState {
    const sim = toSimConfig(normalizeOptions({ seed: 4 }))
    delete sim.wolves
    sim.shelterAccess = structuredClone(SHELTER_ACCESS_CONFIG)
    const made = createWorld({ seed: 4, sim })
    for (let i = 0; i < ticks; i++) tick(made)
    return made
  }
  const load = (made: WorldState, damage: (bad: WorldState) => void, schema = SAVE_SCHEMA) => {
    const bad = structuredClone(made)
    damage(bad)
    return restoreWorld({ schema, world: bad })
  }

  const withShelter = (made: WorldState): Shelter => {
    const shelter: Shelter = { id: 'shelter-90', kind: 'shelter', pos: { x: 3, y: 3 }, size: 3, builderId: null, level: 0 }
    made.structures[shelter.id] = shelter
    return shelter
  }

  it('is schema 23', () => {
    expect(SAVE_SCHEMA).toBe(23)
  })

  it('loads a schema 20 save with an empty shelterAccess block and gives it the start values', () => {
    const made = world()
    const loaded = load(made, (bad) => ((bad.config as { shelterAccess: unknown }).shelterAccess = {}), 20)!
    expect(loaded).not.toBeNull()
    expect(loaded.config.shelterAccess).toEqual(SHELTER_ACCESS_CONFIG)
  })

  it('keeps a saved value over the start value', () => {
    const made = world()
    const loaded = load(made, (bad) => ((bad.config as { shelterAccess: unknown }).shelterAccess = { grantMinAffinity: 30 }))!
    expect(loaded.config.shelterAccess).toEqual({ ...SHELTER_ACCESS_CONFIG, grantMinAffinity: 30 })
  })

  it('round trips guests and a refusal, and goes on tick for tick', async () => {
    const store = fakeStore()
    const saved = world()
    const [a, b] = Object.keys(saved.humans)
    const shelter = withShelter(saved)
    shelter.builderId = a!
    shelter.guestIds = [b!]
    saved.humans[b!]!.memory.places[shelter.id] = { kind: 'shelter', pos: shelter.pos, size: shelter.size, lastSeenTick: 1, refusedTick: 3 }
    expect(await saveWorld(store, saved)).toBe(true)
    const loaded = (await loadWorld(store))!
    expect(loaded).toEqual(saved)
    for (let i = 0; i < 30; i++) {
      tick(saved)
      tick(loaded)
    }
    expect(loaded).toEqual(saved)
  })

  it('drops a save with a bad guest list', () => {
    const made = world()
    const [a, b] = Object.keys(made.humans)
    const shelter = withShelter(made)
    shelter.builderId = a!
    shelter.guestIds = [b!]
    expect(load(made, () => undefined)).not.toBeNull()
    expect(load(made, (bad) => ((bad.structures['shelter-90'] as { guestIds: unknown }).guestIds = 'x'))).toBeNull()
    expect(load(made, (bad) => ((bad.structures['shelter-90'] as { guestIds: unknown }).guestIds = [5]))).toBeNull()
    expect(load(made, (bad) => (bad.structures['shelter-90']!.guestIds = [b!, b!]))).toBeNull()
    expect(load(made, (bad) => (bad.structures['shelter-90']!.guestIds = ['human-ghost']))).toBeNull()
  })
})
