/**
 * Characterization of `WorldScene` as it is now on a joined map (D-075): the copy cameras and
 * everything that crosses the seam. See `worldScene.test.ts` for how to read a trace.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEER, WOLVES, drive, firstTile, middle, people, put, standingAt, started, type Drive } from './sceneHarness'

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

const WORLD = 256 * 16

/** Drags the map by whole steps, so that the view moves by `-dx / zoom`. */
function drag(d: Drive, dx: number, dy: number) {
  d.pointer('pointerdown', { x: 400, y: 300 }, true)
  d.pointer('pointermove', { x: 400 + dx, y: 300 + dy }, true)
  d.pointer('pointerup', { x: 400 + dx, y: 300 + dy })
}

/** Which of the copy cameras draw, by number. */
const visibleCopies = ({ phaser }: Drive) =>
  phaser.cameraList.slice(1).filter(({ visible }) => visible).map(({ name }) => name)

/** Every camera but the main one shows the main view, whole world lengths along. */
function expectAligned({ phaser, camera }: Drive) {
  for (const axis of ['scrollX', 'scrollY'] as const) {
    expect(camera[axis]).toBeGreaterThanOrEqual(0)
    expect(camera[axis]).toBeLessThan(WORLD)
  }
  for (const copy of phaser.cameraList.slice(1)) {
    expect(copy.zoom).toBe(camera.zoom)
    expect(Math.abs(camera.scrollX - copy.scrollX) % WORLD).toBe(0)
    expect(Math.abs(camera.scrollY - copy.scrollY) % WORLD).toBe(0)
  }
}

/** Terrain only in the first four cameras, all other objects only in the last four. */
function expectSplit({ phaser, alive }: Drive) {
  const [layer, ...others] = [...alive()].sort((a, b) => Number(b.name === 'layer#1') - Number(a.name === 'layer#1'))
  expect(layer!.name).toBe('layer#1')
  phaser.cameraList.forEach(({ ignored }, index) => {
    expect(ignored.has(layer!)).toBe(index >= 4)
    expect(others.filter((object) => ignored.has(object) !== index < 4)).toEqual([])
  })
}

describe('WorldScene on a joined map', () => {
  it('creates the terrain copies, then the object copies, then the markers', () => {
    const d = drive(true)
    const lines = d.start()
    expect(d.phaser.cameraList).toHaveLength(8)
    expectSplit(d)
    expectAligned(d)
    expect(lines).toMatchInlineSnapshot(`
      [
        "load.image(tiny-town,/assets/tiny-town/tilemap_packed.png)",
        "textures.createCanvas(tiles,192,176)",
        "textures.createCanvas(terrain,512,352)",
        "make.tilemap({data:[2d523e2e] tileWidth:32 tileHeight:32}) -> tilemap#1",
        "tilemap#1.addTilesetImage(terrain,terrain,32,32)",
        "tilemap#1.createLayer(0,{name:terrain},0,0) -> layer#1",
        "layer#1.setScale(0.5)",
        "cameras.add(0,0,800,600) -> camera#2",
        "cameras.add(0,0,800,600) -> camera#3",
        "cameras.add(0,0,800,600) -> camera#4",
        "cameras.add(0,0,800,600) -> camera#5",
        "camera#5.ignore(layer#1)",
        "cameras.add(0,0,800,600) -> camera#6",
        "camera#6.ignore(layer#1)",
        "cameras.add(0,0,800,600) -> camera#7",
        "camera#7.ignore(layer#1)",
        "cameras.add(0,0,800,600) -> camera#8",
        "camera#8.ignore(layer#1)",
        "add.graphics() -> graphics#1",
        "graphics#1.setDepth(4)",
        "camera#1.ignore(graphics#1)",
        "camera#2.ignore(graphics#1)",
        "camera#3.ignore(graphics#1)",
        "camera#4.ignore(graphics#1)",
        "graphics#1.lineStyle(2,16777215)",
        "graphics#1.strokeCircle(0,0,11.2)",
        "add.rectangle(0,0,16,16) -> rectangle#1",
        "rectangle#1.setDepth(4)",
        "rectangle#1.setVisible(false)",
        "camera#1.ignore(rectangle#1)",
        "camera#2.ignore(rectangle#1)",
        "camera#3.ignore(rectangle#1)",
        "camera#4.ignore(rectangle#1)",
        "camera#1.setZoom(2)",
        "camera#1.centerOn(2088,2152)",
        "camera#1.scrollX = 1688",
        "camera#1.scrollY = 1852",
        "camera#2.setScroll(-2408,1852)",
        "camera#2.setZoom(2)",
        "camera#2.setVisible(false)",
        "camera#3.setScroll(1688,-2244)",
        "camera#3.setZoom(2)",
        "camera#3.setVisible(false)",
        "camera#4.setScroll(-2408,-2244)",
        "camera#4.setZoom(2)",
        "camera#4.setVisible(false)",
        "camera#5.setScroll(1688,1852)",
        "camera#5.setZoom(2)",
        "camera#5.setVisible(true)",
        "camera#6.setScroll(-2408,1852)",
        "camera#6.setZoom(2)",
        "camera#6.setVisible(false)",
        "camera#7.setScroll(1688,-2244)",
        "camera#7.setZoom(2)",
        "camera#7.setVisible(false)",
        "camera#8.setScroll(-2408,-2244)",
        "camera#8.setZoom(2)",
        "camera#8.setVisible(false)",
        "input.on(gameout,fn)",
        "input.on(pointerdown,fn)",
        "input.on(pointermove,fn)",
        "input.on(pointerup,fn)",
        "input.on(pointerupoutside,fn)",
        "input.on(wheel,fn)",
      ]
    `)
  })

  it('makes more copies for a screen wider than the map', () => {
    vi.stubGlobal('screen', { width: 5000, height: 1080 })
    const d = drive(true)
    const lines = d.start()
    d.frame('first')
    // Three across and two down: five terrain copies and six object copies, all of canvas size.
    expect(d.phaser.cameraList).toHaveLength(12)
    expect(d.phaser.cameraList.every(({ width, height }) => width === 800 && height === 600)).toBe(true)
    expect(lines.filter((line) => line.includes('.setScroll('))).toMatchInlineSnapshot(`
      [
        "camera#2.setScroll(-2408,1852)",
        "camera#3.setScroll(-6504,1852)",
        "camera#4.setScroll(1688,-2244)",
        "camera#5.setScroll(-2408,-2244)",
        "camera#6.setScroll(-6504,-2244)",
        "camera#7.setScroll(1688,1852)",
        "camera#8.setScroll(-2408,1852)",
        "camera#9.setScroll(-6504,1852)",
        "camera#10.setScroll(1688,-2244)",
        "camera#11.setScroll(-2408,-2244)",
        "camera#12.setScroll(-6504,-2244)",
      ]
    `)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 86 d5d7dc47 | t0 cam 1688,1852 x2",
        "first | 2758 ad53e968 | t0 cam 1688,1852 x2",
      ]
    `)
  })

  it('runs with the copies aligned and every new object kept out of the terrain cameras', () => {
    const d = started(true)
    const moved = { deer: 0, wolf: 0 }
    for (let i = 1; i <= 15; i++) {
      d.frame(`frame ${i}`, 400)
      expectAligned(d)
      moved.deer += d.drawn(DEER).filter(({ frame }) => frame > 0).length
      moved.wolf += d.drawn(WOLVES).filter(({ frame }) => frame > 0).length
    }
    expectSplit(d)
    expect(d.world.tick).toBe(6)
    expect(moved.deer).toBeGreaterThan(0)
    expect(moved.wolf).toBeGreaterThan(0)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 64 021efbdf | t0 cam 1688,1852 x2",
        "first | 2220 9e46b766 | t0 cam 1688,1852 x2",
        "frame 1 | 382 844576a5 | t0 cam 1688,1852 x2",
        "frame 2 | 382 844576a5 | t0 cam 1688,1852 x2",
        "frame 3 | 382 6cc297f2 | t1 cam 1688,1852 x2",
        "frame 4 | 382 56e777a3 | t1 cam 1688,1852 x2",
        "frame 5 | 382 5fcf4cf0 | t2 cam 1688,1852 x2",
        "frame 6 | 382 b60d4b3d | t2 cam 1688,1852 x2",
        "frame 7 | 382 7e66a2df | t2 cam 1688,1852 x2",
        "frame 8 | 385 365fceff | t3 cam 1688,1852 x2",
        "frame 9 | 384 f03f4ca6 | t3 cam 1688,1852 x2",
        "frame 10 | 384 a69c9b44 | t4 cam 1688,1852 x2",
        "frame 11 | 384 ca300847 | t4 cam 1688,1852 x2",
        "frame 12 | 384 16f8df94 | t4 cam 1688,1852 x2",
        "frame 13 | 382 3bff9147 | t5 cam 1688,1852 x2",
        "frame 14 | 382 734a7061 | t5 cam 1688,1852 x2",
        "frame 15 | 386 1ec8d0a1 | t6 cam 1688,1852 x2",
      ]
    `)
  })

  it('folds the scroll and shows only the copies in view', () => {
    const d = started(true)
    const { scrollX, scrollY } = d.camera
    // The first object copy lies over the map itself; at zoom 2 the view is 400 by 300 pixels.
    expect(visibleCopies(d)).toEqual(['camera#5'])
    drag(d, 2 * (scrollX + 300), 0)
    expect(d.camera.scrollX).toBe(-300)
    d.frame('past the left edge')
    expect(d.camera.scrollX).toBe(WORLD - 300)
    expectAligned(d)
    expect(visibleCopies(d)).toEqual(['camera#2', 'camera#5', 'camera#6'])
    drag(d, 0, 2 * (scrollY + 300))
    d.frame('past the corner')
    expect(d.camera.scrollY).toBe(WORLD - 300)
    expectAligned(d)
    expect(visibleCopies(d)).toHaveLength(7)
    d.wheel(100)
    d.frame('zoomed out', 200)
    expect(d.camera.zoom).toBe(1)
    expectAligned(d)
    drag(d, -400, -400)
    d.frame('back over both edges')
    expect(d.camera).toMatchObject({ scrollX: 100, scrollY: 100 })
    expect(visibleCopies(d)).toEqual(['camera#5'])
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 64 021efbdf | t0 cam 1688,1852 x2",
        "first | 2220 9e46b766 | t0 cam 1688,1852 x2",
        "past the left edge | 385 efa216cd | t0 cam 3796,1852 x2",
        "past the corner | 385 7b220ab8 | t0 cam 3796,3796 x2",
        "zoomed out | 383 4e00eb6f | t0 cam 3796,3796 x1",
        "back over both edges | 385 8a4bb14b | t0 cam 100,100 x1",
      ]
    `)
  })

  it('takes a human, a deer and a wolf the short way across the seam', () => {
    const d = started(true)
    const { store, world } = d
    const { tiles } = world.map
    const seam = firstTile(world, ({ x, y }, i) => x === 0 && y > 40 && tiles[i] === 'grass' && tiles[i + 255] === 'grass')
    const { y } = seam
    const east = { x: 255, y }
    const [a, b] = people(world)
    const deer = Object.values(world.animals!)[0]!
    const wolf = Object.values(world.wolves!)[0]!
    put(a!, east)
    d.frame('tick from the east edge', 1400)
    put(a!, seam)
    put(b!, { x: 40, y: 40 })
    Object.assign(deer.pos, { x: 255, y: y + 2 })
    Object.assign(wolf.pos, { x: 0, y: y + 4 })
    d.frame('animals at the edge')
    Object.assign(deer.pos, { x: 0 })
    Object.assign(wolf.pos, { x: 255 })
    d.frame('crossing')
    expect(store.alpha()).toBe(0.4)
    // 0.4 of a tile east of the last tile's middle, folded to just before the near edge.
    const crossing = { x: 255.9 * 16 - WORLD, y: middle(seam).y }
    expect(standingAt(d, crossing)).toHaveLength(1)
    const [deerImage] = d.drawn(DEER).filter((image) => image.y === middle(deer.pos).y && image.x < 16)
    expect(deerImage!.x).toBeCloseTo(crossing.x)
    expect(deerImage!.flipX).toBe(false)
    const [wolfImage] = d.drawn(WOLVES).filter((image) => image.y === middle(wolf.pos).y && image.x < 16)
    expect(wolfImage!.x).toBeCloseTo(0.1 * 16)
    expect(wolfImage!.flipX).toBe(true)

    store.setPaused(true)
    store.selectHuman(a!.id)
    store.setFollowing(true)
    d.frame('follow across the seam')
    expect(d.camera.scrollX).toBeCloseTo(WORLD + crossing.x - 400)
    expectAligned(d)
    store.setFollowing(false)
    store.selectHuman(null)

    // The view starts left of the edge, so these points lie past the far edge of the map.
    d.click({ x: 400, y: 300 })
    d.frame('clicked past the edge')
    expect(store.selectedHumanId()).toBe(a!.id)
    store.setTool('place_food')
    d.pointer('pointermove', { x: 400 + 5 * 32, y: 300 })
    d.frame('outline past the edge')
    expect(d.highlight()).toMatchObject({ visible: true, y: middle(seam).y })
    expect(d.highlight().x).toBeLessThan(200)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 64 021efbdf | t0 cam 1688,1852 x2",
        "first | 2220 9e46b766 | t0 cam 1688,1852 x2",
        "tick from the east edge | 382 b4ad9e33 | t1 cam 1688,1852 x2",
        "animals at the edge | 382 4d8258d7 | t1 cam 1688,1852 x2",
        "crossing | 382 4278929c | t1 cam 1688,1852 x2",
        "follow across the seam | 384 32636e86 | t1 cam 3694.4,380 x2",
        "clicked past the edge | 384 0ba31061 | t1 cam 3694.4,380 x2",
        "outline past the edge | 385 7ec8252d | t1 cam 3694.4,380 x2",
      ]
    `)
  })

  it('draws a focused shelter, a felled tree, a new shelter and a death in every copy', () => {
    const d = started(true)
    const { store, world } = d
    const [a] = people(world)
    const shelter = Object.values(world.structures)[0]!
    world.structures['shelter-9001'] = { ...shelter, id: 'shelter-9001', pos: { x: 1, y: 2 } }
    const tree = firstTile(world, (_, index) => world.map.tiles[index] === 'tree')
    world.map.tiles[tree.y * world.map.width + tree.x] = 'grass'
    store.selectHuman(a!.id)
    store.focusShelter('shelter-9001')
    store.setFollowing(true)
    const lines = d.frame('focus beside the corner', 1000)
    expect(lines.filter((line) => line.includes('putTileAt'))).toHaveLength(1)
    // The centre is 2.5 and 3.5 tiles in, so the view starts before both edges and is folded.
    expect(d.camera).toMatchObject({ scrollX: WORLD - 360, scrollY: WORLD - 244 })
    expect(d.focusFrame()).toMatchObject({ visible: true, x: 40, y: 56 })
    expectAligned(d)
    expectSplit(d)
    d.frame('follow', 100)
    expectAligned(d)
    a!.life!.hp = -1000
    d.frame('death', 1000)
    expect(world.humans[a!.id]).toBeUndefined()
    expect(d.drawn('human-')).toHaveLength(3)
    d.frame('frame hidden', 1000)
    expect(d.focusFrame().visible).toBe(false)
    expect(d.trace).toMatchInlineSnapshot(`
      [
        "create | 64 021efbdf | t0 cam 1688,1852 x2",
        "first | 2220 9e46b766 | t0 cam 1688,1852 x2",
        "focus beside the corner | 458 0dba46d0 | t1 cam 3736,3852 x2",
        "follow | 385 30f8946c | t1 cam 1689.6,1848.8 x2",
        "death | 381 902340ec | t2 cam 1689.6,1848.8 x2",
        "frame hidden | 382 dad7309e | t3 cam 1689.6,1848.8 x2",
      ]
    `)
  })
})
