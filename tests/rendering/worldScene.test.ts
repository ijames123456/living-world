/**
 * Characterization of `WorldScene` as it is now on a map with hard edges, taken before
 * WorldScene.ts is split. `worldSceneChanges.test.ts` covers what the world does to the picture, and
 * `worldSceneJoined.test.ts` a joined map.
 *
 * Each trace line is one step: how many calls and writes reached Phaser, a hash of them in order,
 * the tick and the camera. The first line that differs names the step; print
 * `d.logs.get('<step>')` before and after a change to see the call that moved.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUSH_FRAMES } from '../../src/rendering/art/terrainTiles'
import {
  DEER, WOLVES, drive, firstTile, middle, people, put, shelterOf, standingAt, started, viewCentre,
} from './sceneHarness'

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

describe('WorldScene on a map with hard edges', () => {
  it('creates the terrain, the markers, the camera and the input handlers in this order', () => {
    expect(drive(false).start()).toMatchInlineSnapshot(`
      [
        "load.image(tiny-town,/assets/tiny-town/tilemap_packed.png)",
        "textures.createCanvas(tiles,192,176)",
        "textures.createCanvas(terrain,512,352)",
        "make.tilemap({data:[ca465934] tileWidth:32 tileHeight:32}) -> tilemap#1",
        "tilemap#1.addTilesetImage(terrain,terrain,32,32)",
        "tilemap#1.createLayer(0,{name:terrain},0,0) -> layer#1",
        "layer#1.setScale(0.5)",
        "add.graphics() -> graphics#1",
        "graphics#1.setDepth(4)",
        "graphics#1.lineStyle(2,16777215)",
        "graphics#1.strokeCircle(0,0,11.2)",
        "add.rectangle(0,0,16,16) -> rectangle#1",
        "rectangle#1.setDepth(4)",
        "rectangle#1.setVisible(false)",
        "camera#1.setZoom(2)",
        "camera#1.setBounds(0,0,4096,4096)",
        "camera#1.centerOn(2152,2200)",
        "input.on(gameout,fn)",
        "input.on(pointerdown,fn)",
        "input.on(pointermove,fn)",
        "input.on(pointerup,fn)",
        "input.on(pointerupoutside,fn)",
        "input.on(wheel,fn)",
      ]
    `)
  })

  it('slides humans, deer and wolves from tile to tile', () => {
    const d = started(false)
    const creatures = () => [...Object.values(d.world.animals!), ...Object.values(d.world.wolves!)].map(({ pos }) => ({ ...pos }))
    const before = creatures()
    const seen = { deer: 0, wolf: 0, human: 0, left: 0 }
    const between = ({ x, y }: { x: number; y: number }) => x % 16 !== 8 || y % 16 !== 8
    for (let i = 1; i <= 15; i++) {
      d.frame(`frame ${i}`, 400)
      seen.deer += d.drawn(DEER).filter(({ frame }) => frame > 0).filter(between).length
      seen.wolf += d.drawn(WOLVES).filter(({ frame }) => frame > 0).filter(between).length
      seen.human += d.drawn('human-').filter(between).length
      seen.left += d.drawn('animal-').filter(({ flipX }) => flipX).length
    }

    expect(d.world.tick).toBe(6)
    expect(creatures()).not.toEqual(before)
    for (const count of Object.values(seen)) expect(count).toBeGreaterThan(0)
    expect(d.drawn(DEER)).toHaveLength(Object.keys(d.world.animals!).length)
    expect(d.drawn(WOLVES)).toHaveLength(Object.keys(d.world.wolves!).length)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 23 dc38da32 | t0 cam 1752,1900 x2",
        "first | 1149 b300aa32 | t0 cam 1752,1900 x2",
        "frame 1 | 360 ea557a97 | t0 cam 1752,1900 x2",
        "frame 2 | 360 ea557a97 | t0 cam 1752,1900 x2",
        "frame 3 | 360 57dfc05b | t1 cam 1752,1900 x2",
        "frame 4 | 360 a3f96a08 | t1 cam 1752,1900 x2",
        "frame 5 | 360 e472f9c2 | t2 cam 1752,1900 x2",
        "frame 6 | 360 2c2b650a | t2 cam 1752,1900 x2",
        "frame 7 | 360 8bd89454 | t2 cam 1752,1900 x2",
        "frame 8 | 360 640101a6 | t3 cam 1752,1900 x2",
        "frame 9 | 360 145fa46a | t3 cam 1752,1900 x2",
        "frame 10 | 360 e5db12eb | t4 cam 1752,1900 x2",
        "frame 11 | 360 b3d7be2a | t4 cam 1752,1900 x2",
        "frame 12 | 360 8ce42145 | t4 cam 1752,1900 x2",
        "frame 13 | 360 dacb67d3 | t5 cam 1752,1900 x2",
        "frame 14 | 360 122db519 | t5 cam 1752,1900 x2",
        "frame 15 | 360 d7789f08 | t6 cam 1752,1900 x2",
      ]
    `)
  })

  it('selects by click, follows, pans by drag and zooms by wheel', () => {
    const d = started(false)
    const [a] = people(d.world)
    d.frame('walking', 400)
    d.click(d.screen(standingAt(d, middle(a!.position))[0]!))
    d.frame('human clicked')
    expect(d.store.selectedHumanId()).toBe(a!.id)
    expect(d.ring()).toMatchObject({ visible: true, ...middle(a!.position) })

    d.store.setFollowing(true)
    d.frame('follow')
    expect(viewCentre(d)).toEqual(middle(a!.position))
    d.frame('follow a tick', 1000)
    d.frame('follow on', 300)
    expect(viewCentre(d)).toEqual({ x: d.ring().x, y: d.ring().y })

    d.pointer('pointerdown', { x: 400, y: 300 }, true)
    d.pointer('pointermove', { x: 398, y: 300 }, true)
    expect(d.store.isFollowing()).toBe(true)
    d.pointer('pointermove', { x: 300, y: 250 }, true)
    expect(d.store.isFollowing()).toBe(false)
    const { x, y } = d.ring()
    expect(viewCentre(d)).toEqual({ x: x + 50, y: y + 25 })
    d.pointer('pointerup', { x: 300, y: 250 })
    d.frame('dragged')
    expect(viewCentre(d)).toEqual({ x: x + 50, y: y + 25 })
    d.pointer('pointermove', { x: 10, y: 10 })
    d.frame('moved without a button')
    expect(viewCentre(d)).toEqual({ x: x + 50, y: y + 25 })

    d.pointer('pointerdown', { x: 200, y: 200 }, true)
    d.pointer('pointerupoutside', { x: -5, y: 200 })
    d.pointer('pointerup', { x: 200, y: 200 })
    expect(d.frame('released outside').some((line) => line.startsWith('view.pickTile'))).toBe(false)

    const bush = Object.values(d.world.resources).find((r) => r.kind === 'food')!
    d.click(d.screen(middle(bush.pos)))
    d.frame('bush clicked')
    expect(d.store.getSnapshot().bush?.id).toBe(bush.id)

    d.wheel(-100)
    expect(d.store.zoom()).toBe(3)
    d.wheel(-100)
    d.frame('zoomed in once', 100)
    expect(d.camera.zoom).toBe(3)
    d.frame('wait', 100)
    d.wheel(0)
    d.wheel(100)
    d.frame('zoomed out')
    expect(d.camera.zoom).toBe(2)

    d.pointer('pointerdown', { x: 0, y: 0 }, true)
    d.pointer('pointermove', { x: 9000, y: 9000 }, true)
    d.pointer('pointerup', { x: 9000, y: 9000 })
    d.frame('dragged past the corner')
    expect(d.camera).toMatchObject({ scrollX: -200, scrollY: -150 })
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 23 dc38da32 | t0 cam 1752,1900 x2",
        "first | 1149 b300aa32 | t0 cam 1752,1900 x2",
        "walking | 360 ea557a97 | t0 cam 1752,1900 x2",
        "human clicked | 362 22de1b8a | t0 cam 1752,1900 x2",
        "follow | 362 ab6f550f | t0 cam 1752,1900 x2",
        "follow a tick | 362 40e08cb1 | t1 cam 1739.2,1900 x2",
        "follow on | 362 7de609da | t1 cam 1729.6,1900 x2",
        "dragged | 366 05a4c5ff | t1 cam 1779.6,1925 x2",
        "moved without a button | 361 382b87c8 | t1 cam 1779.6,1925 x2",
        "released outside | 361 382b87c8 | t1 cam 1779.6,1925 x2",
        "bush clicked | 362 247747b2 | t1 cam 1779.6,1925 x2",
        "zoomed in once | 362 2ac27b73 | t1 cam 1779.6,1925 x3",
        "wait | 361 49361163 | t1 cam 1779.6,1925 x3",
        "zoomed out | 362 86c04088 | t1 cam 1779.6,1925 x2",
        "dragged past the corner | 364 def21a44 | t1 cam -200,-150 x2",
      ]
    `)
  })

  it('outlines the tile a Creator tool would act on, and acts on a click', () => {
    const d = started(false)
    const { store, world } = d
    const shelter = shelterOf(d)
    const near = (x: number, y: number) => Math.hypot(x - shelter.pos.x, y - shelter.pos.y) < 12
    const free = firstTile(world, (pos) => near(pos.x, pos.y) && store.check({ type: 'place_food', pos, amount: 1 }) === null)

    d.pointer('pointermove', d.screen(middle(free)))
    d.frame('select tool has no outline')
    expect(d.highlight().visible).toBe(false)
    store.setTool('place_food')
    d.frame('allowed')
    expect(d.highlight()).toMatchObject({ visible: true, ...middle(free), stroke: 0xffffff })
    d.pointer('pointermove', d.screen(middle(shelter.pos)))
    d.frame('refused')
    expect(d.highlight()).toMatchObject({ visible: true, ...middle(shelter.pos), stroke: 0xf43f5e })
    d.pointer('gameout', { x: 0, y: 0 })
    d.frame('left the canvas')
    expect(d.highlight().visible).toBe(false)

    const bushes = d.tiles(BUSH_FRAMES.full).length
    d.click(d.screen(middle(free)))
    d.frame('food placed')
    expect(d.tiles(BUSH_FRAMES.full)).toHaveLength(bushes + 1)
    // The same tile is refused now, though the pointer did not move.
    expect(d.highlight()).toMatchObject({ visible: true, ...middle(free), stroke: 0xf43f5e })

    store.setTool('add_human')
    const spot = firstTile(world, (pos) =>
      near(pos.x, pos.y) && store.check({ type: 'add_human', pos, sex: 'female', archetype: 'explorer' }) === null)
    d.click(d.screen(middle(spot)))
    d.frame('human added')
    expect(d.drawn('human-')).toHaveLength(5)
    expect(standingAt(d, middle(spot))).toHaveLength(1)

    // Another tool does not select the human under the pointer; moving it jumps without a slide.
    const [a, b] = people(world)
    store.selectHuman(a!.id)
    store.setTool('move_human')
    d.click(d.screen(middle(b!.position)))
    d.frame('move refused')
    expect(store.selectedHumanId()).toBe(a!.id)
    const target = firstTile(world, (pos) =>
      near(pos.x, pos.y) && store.check({ type: 'move_human', humanId: a!.id, pos }) === null)
    d.click(d.screen(middle(target)))
    d.frame('human moved')
    expect(d.ring()).toMatchObject({ visible: true, ...middle(target) })

    d.pointer('pointerdown', { x: 0, y: 0 }, true)
    d.pointer('pointermove', { x: 9000, y: 9000 }, true)
    d.pointer('pointerup', { x: 9000, y: 9000 })
    d.frame('at the corner')
    d.pointer('pointermove', { x: -40, y: 10 }, true)
    d.frame('pointer off the map')
    expect(d.highlight().visible).toBe(false)
    d.pointer('pointerdown', { x: -40, y: 10 }, true)
    d.pointer('pointerup', { x: -40, y: 10 })
    expect(d.frame('click off the map').some((line) => line.startsWith('view.pickTile'))).toBe(false)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 23 dc38da32 | t0 cam 1752,1900 x2",
        "first | 1149 b300aa32 | t0 cam 1752,1900 x2",
        "select tool has no outline | 360 ea557a97 | t0 cam 1752,1900 x2",
        "allowed | 362 46821878 | t0 cam 1752,1900 x2",
        "refused | 362 66c05fad | t0 cam 1752,1900 x2",
        "left the canvas | 360 ea557a97 | t0 cam 1752,1900 x2",
        "food placed | 367 07b3c3ae | t0 cam 1752,1900 x2",
        "human added | 378 598bdb5a | t0 cam 1752,1900 x2",
        "move refused | 370 07844701 | t0 cam 1752,1900 x2",
        "human moved | 370 b5ce7599 | t0 cam 1752,1900 x2",
        "at the corner | 370 650682dd | t0 cam -200,-150 x2",
        "pointer off the map | 369 4f33de5f | t0 cam -200,-150 x2",
        "click off the map | 367 a3cdeb20 | t0 cam -200,-150 x2",
      ]
    `)
  })

  it('goes to a shelter, which wins over following in that frame, and frames it for two seconds', () => {
    const d = started(false)
    const { store, world } = d
    const shelter = shelterOf(d)
    const [a] = people(world)
    put(a!, { x: shelter.pos.x + 9, y: shelter.pos.y + 7 })
    world.structures['shelter-9001'] = { ...shelter, id: 'shelter-9001', pos: { x: 100, y: 90 }, size: 4 }
    store.setPaused(true)
    store.selectHuman(a!.id)

    store.focusShelter(shelter.id)
    store.setFollowing(true)
    d.frame('focus and follow')
    const centre = { x: (shelter.pos.x + 1.5) * 16, y: (shelter.pos.y + 1.5) * 16 }
    expect(store.isFollowing()).toBe(true)
    expect(viewCentre(d)).toEqual(centre)
    expect(d.focusFrame()).toMatchObject({ visible: true, ...centre, width: 48, height: 48 })
    d.frame('follow again', 1500)
    expect(viewCentre(d)).toEqual(middle(a!.position))

    store.focusShelter('shelter-9001')
    d.frame('second focus')
    const second = { x: 102 * 16, y: 92 * 16 }
    expect(viewCentre(d)).toEqual(second)
    expect(d.focusFrame()).toMatchObject({ visible: true, ...second, width: 64, height: 64 })
    d.frame('first timer was removed', 1000)
    expect(d.focusFrame().visible).toBe(true)
    d.frame('second timer', 1000)
    expect(d.focusFrame().visible).toBe(false)
    expect(viewCentre(d)).toEqual(second)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 23 dc38da32 | t0 cam 1752,1900 x2",
        "first | 1149 b300aa32 | t0 cam 1752,1900 x2",
        "focus and follow | 405 b5d87b79 | t0 cam 1736,1852 x2",
        "follow again | 363 51d1bb42 | t0 cam 1864,1948 x2",
        "second focus | 368 c9b1f8f3 | t0 cam 1232,1172 x2",
        "first timer was removed | 362 c159b324 | t0 cam 1232,1172 x2",
        "second timer | 363 84eef07c | t0 cam 1232,1172 x2",
      ]
    `)
  })
})
