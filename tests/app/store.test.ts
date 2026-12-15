import { describe, expect, it } from 'vitest'
import { SimulationStore } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent } from '../../src/simulation/engine/types'

describe('SimulationStore', () => {
  it('buffers exactly the events returned by tick', () => {
    const store = new SimulationStore(createWorld({ seed: 3 }), 100_000)
    const reference = createWorld({ seed: 3 })
    const expected: SimEvent[] = []
    for (let i = 0; i < 600; i++) expected.push(...tick(reference).events)

    for (const count of [1, 0, 7, 192, 400]) store.runTicks(count)

    const { events, tick: storeTick } = store.getSnapshot()
    expect(storeTick).toBe(600)
    expect(expected.length).toBeGreaterThan(0)
    expect(events).toEqual(expected.map((event, i) => ({ ...event, id: i + 1 })))
  })

  it('follows only a selected human and stops when the selection is cleared', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    store.setFollowing(true)
    expect(store.getSnapshot().following).toBe(false)

    const id = store.getSnapshot().humans[0]!.id
    store.selectHuman(id)
    store.setFollowing(true)
    expect(store.getSnapshot().following).toBe(true)
    expect(store.isFollowing()).toBe(true)

    const other = store.getSnapshot().humans[1]!.id
    store.selectHuman(other)
    expect(store.getSnapshot().following).toBe(true)

    store.setFollowing(false)
    expect(store.getSnapshot().following).toBe(false)

    store.setFollowing(true)
    store.selectHuman(null)
    expect(store.getSnapshot().following).toBe(false)
  })

  it('keeps only the newest events up to the capacity, with increasing ids', () => {
    const store = new SimulationStore(createWorld({ seed: 3 }), 10)
    store.runTicks(300)
    store.runTicks(300)
    const { events } = store.getSnapshot()
    expect(events).toHaveLength(10)
    for (let i = 1; i < events.length; i++) expect(events[i]!.id).toBe(events[i - 1]!.id + 1)
    expect(events[0]!.id).toBeGreaterThan(1)
  })

  it('exposes world status, relationships and experiences but not raw memory', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    store.runTicks(200)
    const snapshot = store.getSnapshot()
    expect(snapshot.worldStatus.population).toBe(3)

    const internal = Object.fromEntries(
      Object.values(store.world.humans).map((human) => [human.id, human]),
    )
    let relationships = 0
    for (const view of snapshot.humans) {
      expect('memory' in view).toBe(false)
      const memory = internal[view.id]!.memory
      expect(view.relationships.map((r) => r.humanId)).toEqual(Object.keys(memory.humans).sort())
      for (const relationship of view.relationships) {
        expect(relationship.affinity).toBe(0)
        expect(relationship.name).toBe(internal[relationship.humanId]!.identity.name)
      }
      relationships += view.relationships.length
      expect(view.experiences).toEqual(memory.experiences)
      expect(view.experiences).not.toBe(memory.experiences)
    }
    expect(relationships).toBeGreaterThan(0)
  })
})
