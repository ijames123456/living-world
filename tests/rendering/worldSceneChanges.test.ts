/**
 * Characterization of how `WorldScene` draws changes of the world, on a map with hard edges. See
 * `worldScene.test.ts` for how to read a trace.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUSH_FRAMES } from '../../src/rendering/art/terrainTiles'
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
        "create | 21 bf617510 | t0 cam 1752,1900 x2",
        "first | 1136 b161cd54 | t0 cam 1752,1900 x2",
        "at the door | 362 10e990f6 | t0 cam 1736,1884 x2",
        "inside | 363 e817f81d | t0 cam 1736,1852 x2",
        "hidden human clicked | 363 261886ad | t0 cam 1864,1980 x2",
        "outside again | 362 18a62cea | t0 cam 1864,1980 x2",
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
    // One picture for the whole shelter, in the middle of its 4 x 4 tiles.
    expect(parts.map(({ texture, x, y }) => [texture.key, x, y])).toEqual([['shelter', 1632, 1472]])
    expect(d.drawn('count-')).toHaveLength(2)

    const bush = Object.values(world.resources).find((r) => r.kind === 'food')!
    const bushImage = d.tiles(BUSH_FRAMES.full).find(({ x, y }) => x === middle(bush.pos).x && y === middle(bush.pos).y)!
    store.issue({ type: 'set_food', resourceId: bush.id, amount: 0 })
    d.frame('bush emptied')
    expect(bushImage.frame).toBe(BUSH_FRAMES.empty)
    store.issue({ type: 'set_food', resourceId: bush.id, amount: 2 })
    d.frame('bush regrown')
    expect(bushImage.frame).toBe(BUSH_FRAMES.full)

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
    expect(d.drawn(DEER)).toHaveLength(deer.length - 1)
    expect(d.drawn(WOLVES)).toHaveLength(wolves.length - 1)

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
        "create | 21 bf617510 | t0 cam 1752,1900 x2",
        "first | 1136 b161cd54 | t0 cam 1752,1900 x2",
        "tree felled, no tick yet | 360 6022a1bc | t0 cam 1752,1900 x2",
        "tree redrawn | 361 c77c0069 | t1 cam 1752,1900 x2",
        "tree drawn once | 360 225b7659 | t2 cam 1752,1900 x2",
        "shelter built | 366 a770b2a5 | t2 cam 1752,1900 x2",
        "bush emptied | 361 aae7981d | t2 cam 1752,1900 x2",
        "bush regrown | 361 4ebd9766 | t2 cam 1752,1900 x2",
        "child | 363 7dd2e0ff | t2 cam 1752,1900 x2",
        "grown up | 362 16deb2da | t2 cam 1752,1900 x2",
        "deer and wolf gone | 357 ad8a38c0 | t2 cam 1752,1900 x2",
        "follow | 357 7809918d | t2 cam 1720,1900 x2",
        "death | 353 35f251e2 | t3 cam 1720,1900 x2",
        "camera stays | 350 895e4acd | t4 cam 1720,1900 x2",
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
        const over = d.drawn('icon-').find(({ visible, x }) => visible && Math.abs(x - image.x) < 8)
        const under = d.drawn('bar-').find(({ visible, x }) => visible && x === image.x)
        // The icon's offset from the human: over the head, or by the head of one lying down.
        const icon = over ? `${over.texture.key}@${over.x - image.x},${over.y - image.y}` : '-'
        return `${image.frame} ${icon} ${under?.texture.key ?? '-'}`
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
    expect(shown.drink[0]).toMatch(new RegExp(`^(${poseFrame('right', 'bend')}|${poseFrame('right', 'scoop')}) icon-drop@0,-12 -$`))
    expect(shown.rest.join()).toContain('@-')
    expect(shown.onTheWay[0]).toBe(`${humanFrame('up', 0)} - -`)
    expect(shown).toMatchInlineSnapshot(`
      {
        "ask": [
          "10 icon-ask@0,-12 -",
          "10 icon-ask@0,-12 -",
        ],
        "build": [
          "40 icon-hammer@0,-12 bar-6",
          "40 icon-hammer@0,-12 bar-6",
        ],
        "built": [
          "40 icon-hammer@0,-12 bar-11",
          "41 icon-hammer@0,-12 bar-11",
        ],
        "drink": [
          "32 icon-drop@0,-12 -",
          "33 icon-drop@0,-12 -",
        ],
        "eat": [
          "20 icon-bite@0,-12 -",
          "21 icon-bite@0,-12 -",
        ],
        "gather": [
          "21 icon-berry@0,-12 -",
          "20 icon-berry@0,-12 -",
        ],
        "give": [
          "15 icon-give@0,-12 -",
          "15 icon-give@0,-12 -",
        ],
        "hunt": [
          "29 icon-spear@0,-12 -",
          "28 icon-spear@0,-12 -",
        ],
        "idle": [
          "0 - -",
          "0 - -",
        ],
        "onTheWay": [
          "15 - -",
          "15 - -",
        ],
        "rest": [
          "25 icon-zSmall@-4,-5 -",
          "25 icon-zBig@-2,-10 -",
        ],
        "talk": [
          "10 icon-talkQuiet@0,-12 -",
          "36 icon-talk@0,-12 -",
        ],
        "tooFar": [
          "10 - -",
          "10 - -",
        ],
        "wood": [
          "34 icon-axe@0,-12 -",
          "34 icon-axe@0,-12 -",
        ],
      }
    `)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 21 bf617510 | t0 cam 1752,1900 x2",
        "first | 1136 b161cd54 | t0 cam 1752,1900 x2",
        "idle 0 | 360 490fef70 | t0 cam 1752,1900 x2",
        "idle 1 | 360 490fef70 | t0 cam 1752,1900 x2",
        "drink 0 | 363 5521e75e | t0 cam 1752,1900 x2",
        "drink 1 | 362 98a7040b | t0 cam 1752,1900 x2",
        "wood 0 | 363 cab4e326 | t0 cam 1752,1900 x2",
        "wood 1 | 362 c6d1c391 | t0 cam 1752,1900 x2",
        "gather 0 | 363 cb4a5080 | t0 cam 1752,1900 x2",
        "gather 1 | 362 f3e1e802 | t0 cam 1752,1900 x2",
        "eat 0 | 363 bb081395 | t0 cam 1752,1900 x2",
        "eat 1 | 362 82b6534b | t0 cam 1752,1900 x2",
        "rest outside 0 | 363 90a8c8e6 | t0 cam 1752,1900 x2",
        "rest outside 1 | 363 137ee162 | t0 cam 1752,1900 x2",
        "ask 0 | 363 b5a09a90 | t0 cam 1752,1900 x2",
        "ask 1 | 362 be373a20 | t0 cam 1752,1900 x2",
        "talk 0 | 363 99ad1116 | t0 cam 1752,1900 x2",
        "talk 1 | 363 65ff654e | t0 cam 1752,1900 x2",
        "talk too far 0 | 360 587b9144 | t0 cam 1752,1900 x2",
        "talk too far 1 | 360 587b9144 | t0 cam 1752,1900 x2",
        "give 0 | 363 1e86b89d | t0 cam 1752,1900 x2",
        "give 1 | 362 efac21d1 | t0 cam 1752,1900 x2",
        "hunt 0 | 363 48712c42 | t0 cam 1752,1900 x2",
        "hunt 1 | 362 19ecd867 | t0 cam 1752,1900 x2",
        "build 0 | 366 d395f304 | t0 cam 1752,1900 x2",
        "build 1 | 364 b05c1b15 | t0 cam 1752,1900 x2",
        "build more 0 | 365 14f2ef87 | t0 cam 1752,1900 x2",
        "build more 1 | 364 2453b602 | t0 cam 1752,1900 x2",
        "on the way 0 | 360 0cb2ce70 | t0 cam 1752,1900 x2",
        "on the way 1 | 360 0cb2ce70 | t0 cam 1752,1900 x2",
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
        "create | 20 c75eac48 | t0 cam 0,0 x2",
        "first | 1075 8f12d1cf | t0 cam 0,0 x2",
        "later | 340 6f208722 | t0 cam 0,0 x2",
      ]
    `)
  })
})
