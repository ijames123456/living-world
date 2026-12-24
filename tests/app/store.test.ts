import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_ZOOM, PUBLISH_INTERVAL_MS, SimulationStore, ZOOM_MAX, ZOOM_MIN } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent } from '../../src/simulation/engine/types'
import { getKnowledge, listHumans } from '../../src/simulation/selectors'

/** The first tile a bush can be placed on. */
function freeTile(store: SimulationStore): { x: number; y: number } {
  const { width, height } = store.world.map
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (store.check({ type: 'place_food', pos: { x, y }, amount: 1 }) === null) return { x, y }
    }
  }
  throw new Error('no free tile')
}

describe('SimulationStore', () => {
  it('hands a shelter focus to the camera once and stops following', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    const shelter = Object.values(store.world.structures)[0]!
    store.selectHuman(listHumans(store.world)[0]!.id)
    store.setFollowing(true)

    store.focusShelter(shelter.id)

    expect(store.getSnapshot().following).toBe(false)
    expect(store.takeFocus()).toEqual({ pos: shelter.pos, size: shelter.size })
    expect(store.takeFocus()).toBeNull()
  })

  it('hands a group to the camera, founder first, and stops following', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    const [a, b] = listHumans(store.world)
    const id = `${b!.id}:5`
    for (const human of [a!, b!]) human.memory.group = { id, sinceTick: 5, home: { x: 3, y: 4 }, members: {} }
    store.selectHuman(a!.id)
    store.setFollowing(true)

    store.focusGroup(id)

    expect(store.getSnapshot().following).toBe(false)
    expect(store.takeFocus()).toEqual({ memberIds: [b!.id, a!.id] })
  })

  it('ignores a focus on a group with no living member', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    store.focusGroup('none:1')
    expect(store.takeFocus()).toBeNull()
  })

  it('ignores a focus on an unknown shelter', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    store.focusShelter('shelter-none')
    expect(store.takeFocus()).toBeNull()
  })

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

  describe('frame time budget', () => {
    /** A clock that moves `step` ms every time it is read. */
    function steppedClock(step: number): () => number {
      let t = 0
      return () => (t += step)
    }

    it('stops when the budget is spent and reports how many ticks ran', () => {
      const store = new SimulationStore(createWorld({ seed: 3 }), 200, steppedClock(5))
      // Deadline is 5 + 12 = 17. Tick 1 runs without a read; reads of 10 and 15
      // allow ticks 2 and 3; the read of 20 stops the loop.
      expect(store.runTicks(100, 12)).toBe(3)
      expect(store.getSnapshot().tick).toBe(3)
    })

    it('always runs one tick, even with no budget left', () => {
      const store = new SimulationStore(createWorld({ seed: 3 }), 200, steppedClock(100))
      expect(store.runTicks(50, 0)).toBe(1)
      expect(store.getSnapshot().tick).toBe(1)
    })

    it('runs every tick when the budget is not exceeded', () => {
      const store = new SimulationStore(createWorld({ seed: 3 }), 200, steppedClock(0))
      expect(store.runTicks(20, 12)).toBe(20)
    })

    it('runs nothing and publishes nothing for a count of 0', () => {
      const store = new SimulationStore(createWorld({ seed: 3 }))
      const before = store.getSnapshot()
      expect(store.runTicks(0, 12)).toBe(0)
      expect(store.getSnapshot()).toBe(before)
    })

    it('gives the same world as running the same ticks with no budget', () => {
      const a = new SimulationStore(createWorld({ seed: 5 }), 200, steppedClock(5))
      const b = new SimulationStore(createWorld({ seed: 5 }))
      const ran = a.runTicks(200, 12)
      b.runTicks(ran)
      expect(a.getSnapshot().humans).toEqual(b.getSnapshot().humans)
    })
  })

  describe('Creator commands (D-078)', () => {
    it('applies while paused, logs, feeds the sinks and publishes', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      store.setPaused(true)
      const seen: SimEvent[] = []
      store.addEventSink((events) => seen.push(...events))
      let published = 0
      store.subscribe(() => published++)
      const humanId = store.getSnapshot().humans[0]!.id

      expect(store.issue({ type: 'set_need', humanId, need: 'hunger', value: 40 })).toBeNull()

      const snapshot = store.getSnapshot()
      expect(published).toBe(1)
      expect(snapshot.tick).toBe(0)
      expect(snapshot.humans[0]!.needs.hunger).toBe(40)
      expect(snapshot.events.map((event) => event.type)).toEqual(['creator.need_set'])
      expect(seen.map((event) => event.type)).toEqual(['creator.need_set'])
      expect(store.world.creator.records).toHaveLength(1)
    })

    it('publishes at once, also when the clock held a snapshot back (D-076)', () => {
      let time = 0
      const store = new SimulationStore(createWorld({ seed: 1 }), 200, () => time)
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      time += 1
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      expect(store.getSnapshot().tick).toBe(1)
      const humanId = store.getSnapshot().humans[0]!.id

      expect(store.issue({ type: 'set_need', humanId, need: 'hunger', value: 40 })).toBeNull()
      expect(store.getSnapshot().tick).toBe(2)
      expect(store.getSnapshot().humans[0]!.needs.hunger).toBe(40)

      store.setTool('move_human')
      expect(store.getSnapshot().tool).toBe('move_human')
    })

    it('moves the previous position with a moved human', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      store.runTicks(1)
      const [first, second] = store.getSnapshot().humans
      const pos = second!.position

      expect(store.issue({ type: 'move_human', humanId: first!.id, pos })).toBeNull()

      expect(store.previousPosition(first!.id)).toEqual(pos)
    })

    it('returns why a command is invalid and changes nothing', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      const before = store.getSnapshot()
      const world = structuredClone(store.world)
      const command = { type: 'move_human', humanId: 'human-999', pos: { x: 0, y: 0 } } as const

      expect(store.check(command)).toBe('unknown_human')
      expect(store.issue(command)).toBe('unknown_human')

      expect(store.getSnapshot()).toBe(before)
      expect(store.world).toEqual(world)
    })

    it('checks a valid command without applying it', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      const world = structuredClone(store.world)
      const humanId = store.getSnapshot().humans[0]!.id

      expect(store.check({ type: 'set_need', humanId, need: 'hunger', value: 40 })).toBeNull()

      expect(store.world).toEqual(world)
    })

    it('places a full bush on a picked tile and then says the tile is taken', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      store.setTool('place_food')
      const tile = freeTile(store)
      expect(store.checkTile(tile)).toBe(true)

      store.pickTile(tile)

      expect(store.world.creator.records[0]!.command).toEqual({
        type: 'place_food',
        pos: tile,
        amount: store.world.config.foodCapacity,
      })
      expect(store.getSnapshot().tileProblem).toBe('occupied')
      expect(store.checkTile(null)).toBe(true)
      expect(store.getSnapshot().tileProblem).toBeNull()
    })

    it('moves the selected human to a picked tile, and asks for one first', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      store.setTool('move_human')
      const tile = freeTile(store)

      expect(store.checkTile(tile)).toBe(false)
      expect(store.getSnapshot().tileProblem).toBe('no_human')
      store.pickTile(tile)
      expect(store.world.creator.records).toHaveLength(0)

      const id = store.getSnapshot().humans[0]!.id
      store.selectHuman(id)
      store.pickTile(tile)
      expect(store.world.humans[id]!.position).toEqual(tile)
    })

    it('picks the bush on a tile with the select tool, until a human is selected', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      const bush = Object.values(store.world.resources).find((r) => r.kind === 'food')!

      store.pickTile(bush.pos)
      expect(store.getSnapshot().bush).toMatchObject({ id: bush.id })

      store.selectHuman(store.getSnapshot().humans[0]!.id)
      expect(store.getSnapshot().bush).toBeNull()

      store.pickTile(bush.pos)
      store.pickTile({ x: -1, y: -1 })
      expect(store.getSnapshot().bush).toBeNull()
      expect(store.world.creator.records).toHaveLength(0)
    })

    it('starts with the select tool and publishes a change of tool once', () => {
      const store = new SimulationStore(createWorld({ seed: 1 }))
      expect(store.getSnapshot().tool).toBe('select')
      let published = 0
      store.subscribe(() => published++)

      store.setTool('place_food')
      store.setTool('place_food')

      expect(published).toBe(1)
      expect(store.getSnapshot().tool).toBe('place_food')
      expect(store.toolMode()).toBe('place_food')
    })
  })

  describe('publish interval', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('holds a snapshot back until the interval has passed, but feeds sinks every run', () => {
      let time = 0
      const store = new SimulationStore(createWorld({ seed: 3 }), 200, () => time)
      let batches = 0
      store.addEventSink(() => batches++)
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      time += PUBLISH_INTERVAL_MS - 1
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      expect(store.getSnapshot().tick).toBe(1)
      expect(batches).toBe(2)
      time += 1
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      expect(store.getSnapshot().tick).toBe(3)
    })

    it('publishes a held snapshot from a later frame that runs no tick', () => {
      let time = 0
      let frame: (now: number) => void = () => {}
      vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => {
        frame = callback
        return 1
      })
      const store = new SimulationStore(createWorld({ seed: 3 }), 200, () => time)
      store.runTicks(1)
      store.runTicks(1, Infinity, PUBLISH_INTERVAL_MS)
      expect(store.getSnapshot().tick).toBe(1)
      store.start()
      time = PUBLISH_INTERVAL_MS
      frame(time)
      expect(store.getSnapshot().tick).toBe(2)
    })
  })

  it('keeps the cached knowledge equal to a full scan of memory', () => {
    const store = new SimulationStore(createWorld({ seed: 3 }))
    // The first snapshot, taken in the constructor, fills the cache; later ticks must keep it right.
    for (let run = 0; run < 5; run++) store.runTicks(200)
    for (const human of listHumans(store.world)) {
      const { tiles } = human.memory
      const knowledge = getKnowledge(human)
      expect(knowledge.explored).toBe(tiles.filter((tile) => tile !== null).length / tiles.length)
      expect(knowledge.water).toBe(tiles.includes('water'))
    }
  })

  it('has no effective speed before anything is measured or while paused', () => {
    const store = new SimulationStore(createWorld({ seed: 1 }))
    expect(store.getSnapshot().effectiveSpeed).toBeNull()
    store.setPaused(true)
    expect(store.getSnapshot().effectiveSpeed).toBeNull()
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

describe('SimulationStore zoom', () => {
  const make = () => new SimulationStore(createWorld({ seed: 3 }))

  it('starts at the default', () => {
    expect(make().getSnapshot().zoom).toBe(DEFAULT_ZOOM)
  })

  it('steps one level at a time and stops at both ends', () => {
    const store = make()
    for (let i = 0; i < 10; i++) store.zoomIn()
    expect(store.getSnapshot().zoom).toBe(ZOOM_MAX)
    for (let i = 0; i < 10; i++) store.zoomOut()
    expect(store.getSnapshot().zoom).toBe(ZOOM_MIN)
    store.zoomIn()
    expect(store.zoom()).toBe(ZOOM_MIN + 1)
  })
})
