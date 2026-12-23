/**
 * Characterization of `SimulationStore` as it is now, taken before store.ts is split.
 * Every step pins: publishes (listener calls), clock reads, whether `getSnapshot` changed
 * identity, the return value and a hash of the snapshot. A failing line names its step.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore, useSimulation } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { SimEvent } from '../../src/simulation/engine/types'
import { findTile, firstBush, freeFoodTile, harness, ids } from './storeHarness'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useSyncExternalStore: (subscribe: unknown, getSnapshot: () => unknown) => ({ subscribe, value: getSnapshot() }),
}))

describe('SimulationStore characterization', () => {
  it('view state: pause, speed, selection, follow, focus and zoom', () => {
    const { store, step, trace } = harness()
    // Detached on purpose: the property functions must work without `store.` in front.
    const { setPaused, setSpeed, selectHuman, setFollowing, focusShelter, takeFocus } = store
    const { zoomIn, zoomOut, zoom, selectedHumanId, isFollowing, previousPosition, alpha } = store
    const [a, b] = ids(store)
    const shelter = Object.keys(store.world.structures)[0]!

    step('constructed')
    step('pause', () => setPaused(true))
    step('pause again', () => setPaused(true))
    step('resume', () => setPaused(false))
    step('speed 8', () => setSpeed(8))
    step('speed 8 again', () => setSpeed(8))
    step('follow with nobody', () => setFollowing(true))
    step('select unknown', () => selectHuman('human-999'))
    step('follow unknown', () => setFollowing(true))
    step('select a', () => selectHuman(a!))
    step('follow', () => setFollowing(true))
    step('follow again', () => setFollowing(true))
    step('select b keeps follow', () => selectHuman(b!))
    step('selectedHumanId', () => selectedHumanId())
    step('isFollowing', () => isFollowing())
    step('unfollow', () => setFollowing(false))
    step('follow b', () => setFollowing(true))
    step('select null', () => selectHuman(null))
    step('select null again', () => selectHuman(null))
    step('takeFocus empty', () => takeFocus())
    step('focus unknown', () => focusShelter('shelter-none'))
    step('select a for focus', () => selectHuman(a!))
    step('follow for focus', () => setFollowing(true))
    step('focus shelter', () => focusShelter(shelter))
    step('focus shelter again', () => focusShelter(shelter))
    step('takeFocus', () => takeFocus())
    step('takeFocus twice', () => takeFocus())
    step('zoom', () => zoom())
    for (const n of [1, 2, 3]) step(`zoomIn ${n}`, () => zoomIn())
    for (const n of [1, 2, 3, 4]) step(`zoomOut ${n}`, () => zoomOut())
    step('zoom at min', () => zoom())
    step('previous before any tick', () => previousPosition(a!) ?? 'none')
    step('run 1', () => store.runTicks(1))
    step('previous after 1', () => previousPosition(a!))
    step('run 0', () => store.runTicks(0))
    step('run 300', () => store.runTicks(300))
    step('run budget 12', () => store.runTicks(100, 12))
    step('run held', () => store.runTicks(1, Infinity, 1000))
    step('alpha', () => alpha())

    expect(trace).toMatchInlineSnapshot(`
      [
        "constructed | p0 r0 same - 4576e6e7",
        "pause | p1 r1 new - 132b51ea",
        "pause again | p1 r1 new - 132b51ea",
        "resume | p1 r1 new - 4576e6e7",
        "speed 8 | p1 r1 new - 3d13dbc4",
        "speed 8 again | p1 r1 new - 3d13dbc4",
        "follow with nobody | p0 r0 same - 3d13dbc4",
        "select unknown | p1 r1 new - 5518dc4c",
        "follow unknown | p0 r0 same - 5518dc4c",
        "select a | p1 r1 new - 54fe6948",
        "follow | p1 r1 new - 8f3629a1",
        "follow again | p0 r0 same - 8f3629a1",
        "select b keeps follow | p1 r1 new - a5b44d6b",
        "selectedHumanId | p0 r0 same "human-210" a5b44d6b",
        "isFollowing | p0 r0 same true a5b44d6b",
        "unfollow | p1 r1 new - 691de8c6",
        "follow b | p1 r1 new - a5b44d6b",
        "select null | p1 r1 new - 3d13dbc4",
        "select null again | p1 r1 new - 3d13dbc4",
        "takeFocus empty | p0 r0 same null 3d13dbc4",
        "focus unknown | p0 r0 same - 3d13dbc4",
        "select a for focus | p1 r1 new - 54fe6948",
        "follow for focus | p1 r1 new - 8f3629a1",
        "focus shelter | p1 r1 new - 54fe6948",
        "focus shelter again | p1 r1 new - 54fe6948",
        "takeFocus | p0 r0 same {"pos":{"x":132,"y":133},"size":3} 54fe6948",
        "takeFocus twice | p0 r0 same null 54fe6948",
        "zoom | p0 r0 same 2 54fe6948",
        "zoomIn 1 | p1 r1 new - 58fc30fd",
        "zoomIn 2 | p1 r1 new - 58ef650a",
        "zoomIn 3 | p0 r0 same - 58ef650a",
        "zoomOut 1 | p1 r1 new - 58fc30fd",
        "zoomOut 2 | p1 r1 new - 54fe6948",
        "zoomOut 3 | p1 r1 new - 54f7ad83",
        "zoomOut 4 | p0 r0 same - 54f7ad83",
        "zoom at min | p0 r0 same 1 54f7ad83",
        "previous before any tick | p0 r0 same "none" 54f7ad83",
        "run 1 | p1 r1 new 1 6204e96c",
        "previous after 1 | p0 r0 same {"x":130,"y":134} 6204e96c",
        "run 0 | p0 r0 same 0 6204e96c",
        "run 300 | p1 r1 new 300 74eed634",
        "run budget 12 | p1 r14 new 12 7e61df62",
        "run held | p0 r1 same 1 7e61df62",
        "alpha | p0 r0 same 0 7e61df62",
      ]
    `)
  })

  it('tools: check, pick, issue and the bush editor', () => {
    const { store, step, trace } = harness()
    const { issue, check, checkTile, pickTile, setTool, setNewcomer, toolMode, selectHuman, previousPosition } = store
    const bush = firstBush(store)
    const free = freeFoodTile(store)
    const off = { x: -1, y: -1 }
    const [a] = ids(store)

    step('check tile, select tool', () => checkTile(off))
    step('pick empty, select tool', () => pickTile(free))
    step('pick bush', () => pickTile(bush.pos))
    step('pick bush again', () => pickTile(bush.pos))
    step('set_food on picked bush', () => issue({ type: 'set_food', resourceId: bush.id, amount: 1 }))
    step('set_food rejected', () => issue({ type: 'set_food', resourceId: 'food-999', amount: 1 }))
    step('check rejected', () => check({ type: 'set_need', humanId: 'human-999', need: 'hunger', value: 1 }))
    step('select drops bush', () => selectHuman(null))
    step('tool move', () => setTool('move_human'))
    step('tool move again', () => setTool('move_human'))
    step('toolMode', () => toolMode())
    step('move nobody: check', () => checkTile(free))
    step('move nobody: check again', () => checkTile(free))
    step('move nobody: pick', () => pickTile(free))
    step('check off map', () => checkTile(null))
    step('pick with no problem stored', () => pickTile(free))
    step('newcomer clears problem', () => setNewcomer({ sex: 'male', archetype: 'loner' }))
    step('newcomer same', () => setNewcomer({ sex: 'male', archetype: 'loner' }))
    step('select a', () => selectHuman(a!))
    step('move: check free', () => checkTile(free))
    step('move: pick', () => pickTile(free))
    step('previous after move', () => previousPosition(a!))
    step('move: pick off map', () => pickTile(off))
    step('move: pick off map again', () => pickTile(off))
    step('tool food clears problem', () => setTool('place_food'))
    const next = freeFoodTile(store)
    step('food: check free', () => checkTile(next))
    step('food: pick publishes twice', () => pickTile(next))
    step('food: pick taken', () => pickTile(next))
    step('tool add', () => setTool('add_human'))
    const spot = findTile(store, (pos) => check({ type: 'add_human', pos, sex: 'male', archetype: 'loner' }) === null)
    step('add: check', () => checkTile(spot))
    step('add: pick', () => pickTile(spot))
    step('tool select', () => setTool('select'))
    step('set_need', () => issue({ type: 'set_need', humanId: a!, need: 'hunger', value: 40 }))
    step('set_trait', () => issue({ type: 'set_trait', humanId: a!, trait: 'curiosity', value: 0.5 }))
    step('pick bush for removal', () => pickTile(bush.pos))
    step('bush gone', () => {
      delete store.world.resources[bush.id]
      selectHuman(a!)
      pickTile(bush.pos)
    })

    expect(trace).toMatchInlineSnapshot(`
      [
        "check tile, select tool | p0 r0 same true 4576e6e7",
        "pick empty, select tool | p1 r1 new - 4576e6e7",
        "pick bush | p1 r1 new - 8a852735",
        "pick bush again | p1 r1 new - 8a852735",
        "set_food on picked bush | p1 r1 new null d9c6ed4d",
        "set_food rejected | p0 r0 same "unknown_resource" d9c6ed4d",
        "check rejected | p0 r0 same "unknown_human" d9c6ed4d",
        "select drops bush | p1 r1 new - 4410b553",
        "tool move | p1 r1 new - 6b6071be",
        "tool move again | p0 r0 same - 6b6071be",
        "toolMode | p0 r0 same "move_human" 6b6071be",
        "move nobody: check | p1 r1 new false 7e35b644",
        "move nobody: check again | p0 r0 same false 7e35b644",
        "move nobody: pick | p0 r0 same - 7e35b644",
        "check off map | p1 r1 new true 6b6071be",
        "pick with no problem stored | p1 r1 new - 7e35b644",
        "newcomer clears problem | p1 r1 new - d4ce7260",
        "newcomer same | p1 r1 new - d4ce7260",
        "select a | p1 r1 new - 30ec4fdc",
        "move: check free | p0 r0 same true 30ec4fdc",
        "move: pick | p1 r1 new - 560c715",
        "previous after move | p0 r0 same {"x":0,"y":0} 560c715",
        "move: pick off map | p1 r1 new - 79ec102f",
        "move: pick off map again | p0 r0 same - 79ec102f",
        "tool food clears problem | p1 r1 new - 4fa78e60",
        "food: check free | p0 r0 same true 4fa78e60",
        "food: pick publishes twice | p2 r2 new - 1b31b73b",
        "food: pick taken | p0 r0 same - 1b31b73b",
        "tool add | p1 r1 new - f4fa69f9",
        "add: check | p0 r0 same true f4fa69f9",
        "add: pick | p1 r1 new - 5a3e9586",
        "tool select | p1 r1 new - 6396aa97",
        "set_need | p1 r1 new null 15fbe048",
        "set_trait | p1 r1 new null a222fff6",
        "pick bush for removal | p1 r1 new - 5183dbf4",
        "bush gone | p2 r2 new - 88bdd908",
      ]
    `)
  })

  it('follow drops when the followed human dies or is removed, then extinction stops the world', () => {
    const { store, step, trace } = harness()
    const [a, b] = ids(store)

    store.selectHuman(a!)
    store.setFollowing(true)
    step('run 1', () => store.runTicks(1))
    step('remove followed', () => store.issue({ type: 'remove_human', humanId: a! }))
    step('still following before a tick', () => store.isFollowing())
    step('run 0 keeps follow', () => store.runTicks(0))
    step('run drops follow', () => store.runTicks(1))
    step('follow the gone', () => store.setFollowing(true))
    step('removed stays selected', () => store.selectedHumanId())
    step('removed previous forgotten', () => store.previousPosition(a!) ?? 'none')

    store.selectHuman(b!)
    store.setFollowing(true)
    store.world.humans[b!]!.life!.hp = -1000
    step('followed dies', () => store.runTicks(1))
    step('dead is not followed', () => store.isFollowing())

    for (const id of ids(store)) store.world.humans[id]!.life!.hp = -1000
    step('extinction stops the batch', () => store.runTicks(100))
    step('cannot resume', () => store.setPaused(false))
    step('can pause', () => store.setPaused(true))

    step('load extinct world', () => {
      const loaded = new SimulationStore(store.world, 50, () => 0)
      return [loaded.getSnapshot().paused, loaded.getSnapshot().effectiveSpeed]
    })

    expect(trace).toMatchInlineSnapshot(`
      [
        "run 1 | p1 r1 new 1 91bb1b71",
        "remove followed | p1 r1 new null e4c907b7",
        "still following before a tick | p0 r0 same true e4c907b7",
        "run 0 keeps follow | p0 r0 same 0 e4c907b7",
        "run drops follow | p1 r1 new 1 46e5140e",
        "follow the gone | p0 r0 same - 46e5140e",
        "removed stays selected | p0 r0 same "human-209" 46e5140e",
        "removed previous forgotten | p0 r0 same "none" 46e5140e",
        "followed dies | p1 r1 new 1 a6e9b7e0",
        "dead is not followed | p0 r0 same false a6e9b7e0",
        "extinction stops the batch | p1 r1 new 1 7121a14d",
        "cannot resume | p0 r0 same - 7121a14d",
        "can pause | p1 r1 new - 7121a14d",
        "load extinct world | p0 r0 same [true,null] 7121a14d",
      ]
    `)
  })

  it('calls every event sink before any listener, with the whole batch', () => {
    const { store } = harness(3)
    const log: string[] = []
    const before = () => store.getSnapshot()
    let old = before()
    const sink = (name: string) => (events: readonly SimEvent[]) => {
      log.push(`${name} ${events.length} ${before() === old ? 'old' : 'new'}`)
    }
    const removeFirst = store.addEventSink(sink('sinkA'))
    const unsubscribe = store.subscribe(() => log.push('listenerA'))
    store.addEventSink(sink('sinkB'))
    const twice = () => log.push('listenerB')
    store.subscribe(twice)
    store.subscribe(twice)

    const humanId = ids(store)[0]!
    store.issue({ type: 'set_need', humanId, need: 'hunger', value: 40 })
    old = before()
    store.runTicks(300)
    removeFirst()
    unsubscribe()
    old = before()
    store.issue({ type: 'set_need', humanId, need: 'hunger', value: 30 })

    expect(log).toMatchInlineSnapshot(`
      [
        "sinkA 1 old",
        "sinkB 1 old",
        "listenerA",
        "listenerB",
        "sinkA 99 old",
        "sinkB 99 old",
        "listenerA",
        "listenerB",
        "sinkB 1 old",
        "listenerB",
      ]
    `)
  })

  it('publishes exactly once on selectHuman, also when a bush was picked', () => {
    const { store } = harness()
    store.pickTile(firstBush(store).pos)
    expect(store.getSnapshot().bush).not.toBeNull()
    let published = 0
    store.subscribe(() => published++)

    store.selectHuman(ids(store)[0]!)

    expect(published).toBe(1)
    expect(store.getSnapshot().bush).toBeNull()
  })

  it('publishes the birth traits of a New Game world, which has trait drift (D-100)', () => {
    const world = createWorld({ seed: 7, sim: toSimConfig(normalizeOptions({ seed: 7 })) })
    const human = Object.values(world.humans)[0]!
    const born = human.personality.courage
    human.personality.courage = born / 2

    const view = new SimulationStore(world, 50, () => 0).getSnapshot().humans.find((h) => h.id === human.id)!

    expect(view.innate?.courage).toBe(born)
    expect(view.personality.courage).toBe(born / 2)
  })

  it('gives useSimulation the store subscribe and the latest snapshot', () => {
    const { store } = harness()
    expect(useSimulation(store)).toEqual({ subscribe: store.subscribe, value: store.getSnapshot() })
  })
})

describe('SimulationStore.start characterization', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('runs ticks per frame and cancels the pending frame on stop', () => {
    const callbacks: ((now: number) => void)[] = []
    const cancelled: number[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: (now: number) => void) => callbacks.push(callback))
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => cancelled.push(handle))
    const { store, step, trace, skip, readsSoFar } = harness()
    let time = 0
    const frame = (elapsed: number) => {
      time += elapsed
      callbacks.at(-1)!(time)
      return [store.world.tick, store.alpha(), store.getSnapshot().effectiveSpeed, callbacks.length]
    }

    const stop = store.start()
    expect(callbacks).toHaveLength(1)
    expect(readsSoFar()).toBe(0)
    step('first frame', () => frame(5000))
    step('400 ms', () => frame(400))
    step('600 ms', () => frame(600))
    step('speed 256', () => store.setSpeed(256))
    for (let i = 1; i <= 8; i++) step(`fast frame ${i}`, () => frame(100))
    step('gap frame', () => frame(1000))
    skip(100)
    step('held snapshot sent after the gap', () => frame(10))
    step('pause', () => store.setPaused(true))
    step('paused frame', () => frame(1000))
    step('resume at speed 1', () => {
      store.setPaused(false)
      store.setSpeed(1)
    })
    for (let i = 1; i <= 7; i++) step(`slow frame ${i}`, () => frame(200))
    step('stop', stop)

    expect(cancelled).toEqual([callbacks.length])
    expect(trace).toMatchInlineSnapshot(`
      [
        "first frame | p0 r1 same [0,0,null,2] 4576e6e7",
        "400 ms | p0 r1 same [0,0.4,null,3] 4576e6e7",
        "600 ms | p1 r3 new [1,0,null,4] c924f254",
        "speed 256 | p1 r1 new - 9f2f4316",
        "fast frame 1 | p0 r15 same [13,0.6,null,5] 9f2f4316",
        "fast frame 2 | p0 r15 same [25,0.2,null,6] 9f2f4316",
        "fast frame 3 | p0 r15 same [37,0.8,null,7] 9f2f4316",
        "fast frame 4 | p0 r15 same [49,0.4,null,8] 9f2f4316",
        "fast frame 5 | p0 r15 same [61,0,null,9] 9f2f4316",
        "fast frame 6 | p0 r15 same [73,0.6,null,10] 9f2f4316",
        "fast frame 7 | p1 r15 new [85,0.2,120,11] d7b16a0a",
        "fast frame 8 | p0 r15 same [97,0.8,120,12] d7b16a0a",
        "gap frame | p0 r15 same [109,0.8,120,13] d7b16a0a",
        "held snapshot sent after the gap | p1 r5 new [112,0.36,null,14] 2a681358",
        "pause | p1 r1 new - 4df43dff",
        "paused frame | p0 r1 same [112,0.36,null,15] 4df43dff",
        "resume at speed 1 | p2 r2 new - 9fb61486",
        "slow frame 1 | p0 r1 same [112,0.56,null,16] 9fb61486",
        "slow frame 2 | p0 r1 same [112,0.76,null,17] 9fb61486",
        "slow frame 3 | p0 r1 same [112,0.96,null,18] 9fb61486",
        "slow frame 4 | p0 r3 same [113,0.16,null,19] 9fb61486",
        "slow frame 5 | p0 r2 same [113,0.36,null,20] 9fb61486",
        "slow frame 6 | p0 r2 same [113,0.56,null,21] 9fb61486",
        "slow frame 7 | p0 r2 same [113,0.76,null,22] 9fb61486",
        "stop | p0 r0 same 1 9fb61486",
      ]
    `)
  })
})
