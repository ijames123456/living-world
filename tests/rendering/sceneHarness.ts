/** Drives a `WorldScene` on a real store and a fake Phaser, one hashed log line per frame. */
import { vi } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore } from '../../src/app/store'
import { COMPOSED } from '../../src/rendering/art/sprites'
import { TILE_PIXELS, WorldScene } from '../../src/rendering/scenes/WorldScene'
import type { TilePos } from '../../src/shared/utils/grid'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { idle } from '../../src/simulation/human/activity'
import { fakeOf, hashText, type FakeObject, type Recorder } from './fakePhaser'

/** What the scene asks the app to do. Reads such as `alpha` are left out of the log. */
const REQUESTS: ReadonlySet<string> = new Set([
  'selectHuman', 'setFollowing', 'takeFocus', 'zoomIn', 'zoomOut', 'checkTile', 'pickTile',
])

/** The store as the scene sees it, with its requests in the same log as the Phaser calls. */
function watchedView(store: SimulationStore, recorder: () => Recorder): SimulationStore {
  return new Proxy(store, {
    get: (target, key) => {
      const value: unknown = Reflect.get(target, key, target)
      if (typeof key !== 'string' || !REQUESTS.has(key) || typeof value !== 'function') return value
      return (...args: unknown[]) => {
        const result: unknown = value.apply(target, args)
        const format = (item: unknown) => recorder().format(item)
        recorder().log(`view.${key}(${args.map(format).join(',')}) -> ${format(result)}`)
        return result
      }
    },
  })
}

export function newWorld(wrap: boolean): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed: 7, humanCount: 4 }))
  sim.startingShelter = true
  sim.wrap = wrap
  return createWorld({ seed: 7, sim })
}

/** The middle of a tile in world pixels. */
export const middle = ({ x, y }: TilePos) => ({ x: (x + 0.5) * TILE_PIXELS, y: (y + 0.5) * TILE_PIXELS })

/** Stub `requestAnimationFrame` is left in place: call `vi.unstubAllGlobals` after each test. */
export function drive(wrap: boolean, world = newWorld(wrap)) {
  let reads = 0
  const store = new SimulationStore(world, 50, () => ++reads)
  const scene: WorldScene = new WorldScene(watchedView(store, () => fakeOf(scene).recorder))
  const phaser = fakeOf(scene)
  const camera = phaser.cameraList[0]!
  const trace: string[] = []
  const logs = new Map<string, string[]>()

  let loop: (now: number) => void = () => undefined
  vi.stubGlobal('requestAnimationFrame', (next: (now: number) => void) => {
    loop = next
    return 1
  })
  let now = 0
  store.start()
  loop(now)

  /** Ends a step: its log becomes one line of the trace. */
  const close = (name: string) => {
    const lines = phaser.recorder.take()
    logs.set(name, lines)
    const at = [camera.scrollX, camera.scrollY].map((n) => Math.round(n * 10) / 10).join(',')
    trace.push(`${name} | ${lines.length} ${hashText(lines.join('\n'))} | t${world.tick} cam ${at} x${camera.zoom}`)
    return lines
  }

  const start = () => {
    scene.preload()
    scene.create()
    const lines = close('create')
    phaser.render()
    return lines
  }

  /** `ms` pass, the store runs its ticks (1 s each at speed 1), the scene updates, Phaser renders. */
  const frame = (name: string, ms = 0) => {
    now += ms
    loop(now)
    phaser.advance(ms)
    scene.update()
    phaser.render()
    return close(name)
  }

  const pointer = (event: string, at: TilePos, isDown = false) => {
    Object.assign(phaser.activePointer, at, { isDown })
    phaser.emit(event, phaser.activePointer, [])
  }
  /** Where a world point is on the screen now. */
  const screen = (at: TilePos) => camera.screenPoint(at.x, at.y)
  const click = (at: TilePos) => {
    pointer('pointerdown', at, true)
    pointer('pointerup', at)
  }
  const wheel = (deltaY: number) => phaser.emit('wheel', phaser.activePointer, [], 0, deltaY, 0)

  const alive = () => phaser.objects.filter((object) => !object.destroyed)
  /** Living objects with a texture key that starts with `prefix`. */
  const drawn = (prefix: string) => alive().filter(({ texture }) => texture.key.startsWith(prefix))
  /** Living atlas images showing one of `frames`. */
  const tiles = (...frames: number[]) => drawn('tiles').filter(({ frame: shown }) => frames.includes(shown))
  const ring = () => phaser.objects.find(({ name }) => name === 'graphics#1')!
  const highlight = () => phaser.objects.find(({ name }) => name === 'rectangle#1')!
  const focusFrame = () => phaser.objects.find(({ name }) => name === 'rectangle#2')!

  return {
    store, world, phaser, camera, trace, logs, start, frame, pointer, screen, click, wheel,
    alive, drawn, tiles, ring, highlight, focusFrame,
  }
}

export type Drive = ReturnType<typeof drive>

/** A started scene, past its first frame. */
export function started(wrap: boolean): Drive {
  const d = drive(wrap)
  d.start()
  d.frame('first')
  return d
}

/** Atlas frames of a deer and a wolf: standing, then the two steps. */
export const DEER = [COMPOSED.deer, COMPOSED.deerStepA, COMPOSED.deerStepB]
export const WOLVES = [COMPOSED.wolf, COMPOSED.wolfStepA, COMPOSED.wolfStepB]

/** The world point in the middle of the main view. */
export const viewCentre = ({ camera }: Drive) => ({
  x: camera.scrollX + camera.width / 2,
  y: camera.scrollY + camera.height / 2,
})

/** The starting shelter. */
export const shelterOf = ({ world }: Drive) => Object.values(world.structures)[0]!

/** Humans in id order. */
export const people = (world: WorldState): Human[] => Object.keys(world.humans).sort().map((id) => world.humans[id]!)

export const put = (human: Human, at: TilePos, activity: Partial<Human['activity']> = {}) => {
  human.position = { x: at.x, y: at.y }
  human.activity = { ...idle(0), ...activity }
}

/** The human images standing at a world pixel. */
export const standingAt = ({ drawn }: Drive, at: TilePos): FakeObject[] =>
  drawn('human-').filter(({ x, y }) => Math.hypot(x - at.x, y - at.y) < 0.01)

/** The first tile, row by row, that matches. */
export function firstTile({ map }: WorldState, match: (pos: TilePos, index: number) => boolean): TilePos {
  const index = map.tiles.findIndex((_, i) => match({ x: i % map.width, y: Math.floor(i / map.width) }, i))
  if (index < 0) throw new Error('no such tile')
  return { x: index % map.width, y: Math.floor(index / map.width) }
}
