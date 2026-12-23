/**
 * Characterization of how `WorldScene` draws changes of the world, on a map with hard edges. See
 * `worldScene.test.ts` for how to read a trace.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COMPOSED, EMPTY_BUSH } from '../../src/rendering/art/sprites'
import { humanFrame, poseFrame } from '../../src/rendering/art/textures'
import type { Human } from '../../src/simulation/engine/types'
import { entryOf } from '../../src/simulation/world/shelters'
import {
  DEER, WOLVES, drive, firstTile, middle, newWorld, people, put, shelterOf, standingAt, started, viewCentre,
} from './sceneHarness'

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

describe('WorldScene drawing a changing world', () => {
  it('hides a human inside a shelter, counts it and keeps the camera on the shelter', () => {
    const d = started(false)
    const { store, world } = d
    const shelter = shelterOf(d)
    const [a, b] = people(world)
    const entry = entryOf(world.map, shelter)!
    store.setPaused(true)
    store.selectHuman(a!.id)
    store.setFollowing(true)
    // Aside, so that only the hidden human is near the door.
    for (const human of people(world).slice(1)) put(human, { x: shelter.pos.x + 9, y: shelter.pos.y + 9 })
    put(a!, entry)
    d.frame('at the door')
    expect(d.ring()).toMatchObject({ visible: true, ...middle(entry) })
    expect(d.drawn('count-').map(({ texture }) => texture.key)).toEqual(['count-0-3'])
    const image = standingAt(d, middle(entry))[0]!

    put(a!, entry, { kind: 'rest', targetId: shelter.id, workTicks: 1 })
    d.frame('inside')
    expect(image.visible).toBe(false)
    expect(d.ring().visible).toBe(false)
    expect(viewCentre(d)).toEqual({ x: (shelter.pos.x + 1.5) * 16, y: (shelter.pos.y + 1.5) * 16 })
    expect(d.drawn('count-').map(({ texture }) => texture.key)).toEqual(['count-1-3'])

    store.selectHuman(b!.id)
    d.click(d.screen(middle(entry)))
    d.frame('hidden human clicked')
    expect(store.selectedHumanId()).toBe(b!.id)

    put(a!, entry)
    d.frame('outside again')
    expect(image.visible).toBe(true)
    expect(d.drawn('count-').map(({ texture }) => texture.key)).toEqual(['count-0-3'])
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 21 80623010 | t0 cam 1752,1900 x2",
        "first | 901 b64e8cbc | t0 cam 1752,1900 x2",
        "at the door | 362 d193a481 | t0 cam 1736,1884 x2",
        "inside | 363 1f2272ee | t0 cam 1736,1852 x2",
        "hidden human clicked | 363 1bb69a9c | t0 cam 1864,1980 x2",
        "outside again | 362 deaf5429 | t0 cam 1864,1980 x2",
      ]
    `)
  })

  it('follows changes of the world: trees, shelters, bushes, ages, deaths and lost animals', () => {
    const d = started(false)
    const { store, world } = d
    const [a, b] = people(world)
    const tree = firstTile(world, (_, index) => world.map.tiles[index] === 'tree')
    const putTile = (lines: string[]) => lines.filter((line) => line.includes('putTileAt'))
    world.map.tiles[tree.y * world.map.width + tree.x] = 'grass'
    expect(putTile(d.frame('tree felled, no tick yet'))).toEqual([])
    const felled = putTile(d.frame('tree redrawn', 1000))
    expect(felled).toHaveLength(1)
    expect(felled[0]).toMatch(new RegExp(String.raw`\(\d,${tree.x},${tree.y}\)$`))
    expect(putTile(d.frame('tree drawn once', 1000))).toEqual([])
    store.setPaused(true)

    // Its id sorts before the one drawn already.
    const shelter = shelterOf(d)
    world.structures['shelter-0'] = { ...shelter, id: 'shelter-0', pos: { x: 100, y: 90 }, size: 4 }
    d.frame('shelter built')
    const parts = d.alive().filter(({ depth, x, y }) => depth === 1 && x > 1600 && x < 1664 && y > 1440 && y < 1504)
    expect(parts.map(({ frame }) => frame)).toEqual([52, 53, 53, 54, 64, 65, 65, 66, 64, 65, 65, 66, 72, 85, 85, 75])
    expect(d.drawn('count-')).toHaveLength(2)

    const bush = Object.values(world.resources).find((r) => r.kind === 'food')!
    const bushImage = d.tiles(COMPOSED.berryBush).find(({ x, y }) => x === middle(bush.pos).x && y === middle(bush.pos).y)!
    store.issue({ type: 'set_food', resourceId: bush.id, amount: 0 })
    d.frame('bush emptied')
    expect(bushImage.frame).toBe(EMPTY_BUSH)
    store.issue({ type: 'set_food', resourceId: bush.id, amount: 2 })
    d.frame('bush regrown')
    expect(bushImage.frame).toBe(COMPOSED.berryBush)

    const { bornTick } = b!.life!
    b!.life!.bornTick = world.tick
    d.frame('child')
    const children = d.drawn('human-').filter(({ texture }) => texture.key.endsWith('-child'))
    expect(children).toHaveLength(1)
    b!.life!.bornTick = bornTick
    d.frame('grown up')
    expect(children[0]!.texture.key).not.toContain('child')

    const deer = Object.keys(world.animals!)
    const wolves = Object.keys(world.wolves!)
    delete world.animals![deer[3]!]
    delete world.wolves![wolves[0]!]
    d.frame('deer and wolf gone')
    expect(d.tiles(...DEER)).toHaveLength(deer.length - 1)
    expect(d.tiles(...WOLVES)).toHaveLength(wolves.length - 1)

    store.setPaused(false)
    store.selectHuman(a!.id)
    store.setFollowing(true)
    d.frame('follow')
    expect(d.ring().visible).toBe(true)
    const living = d.alive().length
    a!.life!.hp = -1000
    d.frame('death', 1000)
    expect(world.humans[a!.id]).toBeUndefined()
    // The image, the icon and the bar.
    expect(living - d.alive().length).toBe(3)
    expect(d.ring().visible).toBe(false)
    const { scrollX, scrollY } = d.camera
    d.frame('camera stays', 1000)
    expect(d.camera).toMatchObject({ scrollX, scrollY })
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 21 80623010 | t0 cam 1752,1900 x2",
        "first | 901 b64e8cbc | t0 cam 1752,1900 x2",
        "tree felled, no tick yet | 360 e411cc79 | t0 cam 1752,1900 x2",
        "tree redrawn | 361 37545b63 | t1 cam 1752,1900 x2",
        "tree drawn once | 360 003b04d5 | t2 cam 1752,1900 x2",
        "shelter built | 395 a59081ff | t2 cam 1752,1900 x2",
        "bush emptied | 361 468470d4 | t2 cam 1752,1900 x2",
        "bush regrown | 361 a533778c | t2 cam 1752,1900 x2",
        "child | 363 e48cb32b | t2 cam 1752,1900 x2",
        "grown up | 362 abc0746f | t2 cam 1752,1900 x2",
        "deer and wolf gone | 357 d193bb44 | t2 cam 1752,1900 x2",
        "follow | 357 0d725507 | t2 cam 1720,1900 x2",
        "death | 353 55f51510 | t3 cam 1720,1900 x2",
        "camera stays | 350 da1bf1c6 | t4 cam 1720,1900 x2",
      ]
    `)
  })

  it('shows what each human does: pose, icon, side and progress', () => {
    const d = started(false)
    const { world } = d
    d.store.setPaused(true)
    const [a, b] = people(world)
    const grassBeside = (match: (index: number) => boolean) =>
      firstTile(world, ({ x, y }, i) => world.map.tiles[i] === 'grass' && x > 0 && y > 0 && match(i + 1))
    const shore = grassBeside((i) => world.map.tiles[i] === 'water')
    const wood = grassBeside((i) => world.map.tiles[i] === 'tree')
    const bush = Object.values(world.resources).find((r) => r.kind === 'food')!
    const deer = Object.values(world.animals!)[0]!
    const here = { x: 130, y: 140 }
    const right = { x: 131, y: 140 }

    const show = (name: string, at: { x: number; y: number }, activity: Partial<Human['activity']>) => {
      put(a!, at, activity)
      return [0, 1].map((n) => {
        d.frame(`${name} ${n}`, n === 0 ? 0 : 400)
        const image = standingAt(d, middle(at)).at(0)!
        const over = d.drawn('icon-').find(({ visible, x }) => visible && x === image.x)
        const under = d.drawn('bar-').find(({ visible, x }) => visible && x === image.x)
        return `${image.frame} ${over?.texture.key ?? '-'} ${under?.texture.key ?? '-'}`
      })
    }
    put(b!, right)
    const partner = { targetId: b!.id }
    const shown = {
      idle: show('idle', here, {}),
      drink: show('drink', shore, { kind: 'drink' }),
      wood: show('wood', wood, { kind: 'gather_wood' }),
      gather: show('gather', { x: bush.pos.x, y: bush.pos.y - 1 }, { kind: 'gather', targetId: bush.id }),
      eat: show('eat', here, { kind: 'eat' }),
      rest: show('rest outside', here, { kind: 'rest', workTicks: 1 }),
      ask: show('ask', here, { kind: 'socialize', ...partner }),
      talk: show('talk', here, { kind: 'converse', ...partner }),
      tooFar: show('talk too far', { x: 128, y: 140 }, { kind: 'converse', ...partner }),
      give: show('give', { x: 131, y: 141 }, { kind: 'share_food', ...partner }),
      hunt: show('hunt', { x: deer.pos.x + 1, y: deer.pos.y }, { kind: 'hunt', targetId: deer.id }),
      build: show('build', here, { kind: 'build', target: { x: 130, y: 136 }, workTicks: 15 }),
      built: show('build more', here, { kind: 'build', target: { x: 130, y: 136 }, workTicks: 29 }),
      onTheWay: show('on the way', here, { kind: 'eat', path: [right] }),
    }

    expect(shown.idle[0]).toBe(`${humanFrame('down', 0)} - -`)
    expect(shown.drink[0]).toMatch(new RegExp(`^(${poseFrame('right', 'bend')}|${poseFrame('right', 'scoop')}) icon-drop -$`))
    expect(shown.onTheWay[0]).toBe(`${humanFrame('up', 0)} - -`)
    expect(shown).toMatchInlineSnapshot(`
      {
        "ask": [
          "6 icon-ask -",
          "6 icon-ask -",
        ],
        "build": [
          "29 icon-hammer bar-6",
          "29 icon-hammer bar-6",
        ],
        "built": [
          "29 icon-hammer bar-11",
          "30 icon-hammer bar-11",
        ],
        "drink": [
          "22 icon-drop -",
          "23 icon-drop -",
        ],
        "eat": [
          "12 icon-bite -",
          "13 icon-bite -",
        ],
        "gather": [
          "13 icon-berry -",
          "12 icon-berry -",
        ],
        "give": [
          "9 icon-give -",
          "9 icon-give -",
        ],
        "hunt": [
          "20 icon-spear -",
          "19 icon-spear -",
        ],
        "idle": [
          "0 - -",
          "0 - -",
        ],
        "onTheWay": [
          "9 - -",
          "9 - -",
        ],
        "rest": [
          "12 icon-zSmall -",
          "12 icon-zBig -",
        ],
        "talk": [
          "6 icon-talkQuiet -",
          "26 icon-talk -",
        ],
        "tooFar": [
          "6 - -",
          "6 - -",
        ],
        "wood": [
          "24 icon-axe -",
          "24 icon-axe -",
        ],
      }
    `)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 21 80623010 | t0 cam 1752,1900 x2",
        "first | 901 b64e8cbc | t0 cam 1752,1900 x2",
        "idle 0 | 360 644b5c15 | t0 cam 1752,1900 x2",
        "idle 1 | 360 644b5c15 | t0 cam 1752,1900 x2",
        "drink 0 | 363 491e5f76 | t0 cam 1752,1900 x2",
        "drink 1 | 362 1fd27681 | t0 cam 1752,1900 x2",
        "wood 0 | 363 b938de18 | t0 cam 1752,1900 x2",
        "wood 1 | 362 29e2c01f | t0 cam 1752,1900 x2",
        "gather 0 | 363 94cec80a | t0 cam 1752,1900 x2",
        "gather 1 | 362 ca94b8f8 | t0 cam 1752,1900 x2",
        "eat 0 | 363 6558e63d | t0 cam 1752,1900 x2",
        "eat 1 | 362 29b93439 | t0 cam 1752,1900 x2",
        "rest outside 0 | 363 6971fc91 | t0 cam 1752,1900 x2",
        "rest outside 1 | 363 834aaf39 | t0 cam 1752,1900 x2",
        "ask 0 | 363 898e2e28 | t0 cam 1752,1900 x2",
        "ask 1 | 362 0f254300 | t0 cam 1752,1900 x2",
        "talk 0 | 363 5284b89e | t0 cam 1752,1900 x2",
        "talk 1 | 363 95c15dc6 | t0 cam 1752,1900 x2",
        "talk too far 0 | 360 d239b462 | t0 cam 1752,1900 x2",
        "talk too far 1 | 360 d239b462 | t0 cam 1752,1900 x2",
        "give 0 | 363 80ba0213 | t0 cam 1752,1900 x2",
        "give 1 | 362 80d679ed | t0 cam 1752,1900 x2",
        "hunt 0 | 363 31065db6 | t0 cam 1752,1900 x2",
        "hunt 1 | 362 d6923546 | t0 cam 1752,1900 x2",
        "build 0 | 366 789f92fc | t0 cam 1752,1900 x2",
        "build 1 | 364 785edfc3 | t0 cam 1752,1900 x2",
        "build more 0 | 365 32bfbb6b | t0 cam 1752,1900 x2",
        "build more 1 | 364 cd6d602f | t0 cam 1752,1900 x2",
        "on the way 0 | 360 9a9d08c2 | t0 cam 1752,1900 x2",
        "on the way 1 | 360 9a9d08c2 | t0 cam 1752,1900 x2",
      ]
    `)
  })

  it('starts and runs with nobody alive', () => {
    const world = newWorld(false)
    world.humans = {}
    const d = drive(false, world)
    const lines = d.start()
    d.frame('first')
    d.frame('later', 1000)
    expect(lines.some((line) => line.includes('centerOn'))).toBe(false)
    expect(d.drawn('human-')).toEqual([])
    expect(d.ring().visible).toBe(false)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 20 b9fdf548 | t0 cam 0,0 x2",
        "first | 845 ffd9ee1a | t0 cam 0,0 x2",
        "later | 340 04958c1b | t0 cam 0,0 x2",
      ]
    `)
  })
})
