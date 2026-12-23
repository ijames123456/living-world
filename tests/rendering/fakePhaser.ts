/**
 * A stand-in for the `phaser` module that records what a scene does to it. Every method call and
 * every property write on the scene's plugins, and on the objects they make, becomes one log line,
 * in order. Calls that only read (`READS`) are left out, so they may move freely.
 *
 * The camera maths follows `BaseCamera` and `Camera.preRender` of Phaser 4.3: `centerOn` clamps to
 * the bounds, a written scroll is clamped only when rendered, and `getWorldPoint` answers from the
 * last rendered frame.
 */

/** Methods that change nothing. They still have to exist here, but they are not logged. */
const READS: ReadonlySet<string> = new Set(['getWorldPoint', 'exists', 'get'])

/** FNV-1a. */
export function hashText(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

type Method = (...args: unknown[]) => unknown

export class Recorder {
  private lines: string[] = []
  private readonly names = new WeakMap<object, string>()
  private readonly counts = new Map<string, number>()

  log(line: string): void {
    this.lines.push(line)
  }

  /** The lines since the last call. */
  take(): string[] {
    const lines = this.lines
    this.lines = []
    return lines
  }

  /** `kind#n`, counted per kind, so a name also says when the object was made. */
  numbered(kind: string): string {
    const n = (this.counts.get(kind) ?? 0) + 1
    this.counts.set(kind, n)
    return `${kind}#${n}`
  }

  format(value: unknown): string {
    // Three decimals of a pixel, and no -0: the same sum in another order is not a difference.
    if (typeof value === 'number') return String(Math.round(value * 1000) / 1000 + 0)
    if (typeof value === 'function') return 'fn'
    if (value === null || typeof value !== 'object') return String(value)
    const name = this.names.get(value)
    if (name) return name
    if (Array.isArray(value)) return `[${hashText(JSON.stringify(value))}]`
    return `{${Object.entries(value).map(([key, v]) => `${key}:${this.format(v)}`).join(' ')}}`
  }

  /** `target` behind a proxy that logs its calls and writes under `name`. */
  watch<T extends object>(name: string, target: T): T {
    const call = (method: string, run: Method) => (...args: unknown[]) => {
      if ((target as { destroyed?: boolean }).destroyed) throw new Error(`${name}.${method} after destroy`)
      const result = run.apply(target, args)
      if (!READS.has(method)) {
        const made = typeof result === 'object' && result !== null ? this.names.get(result) : undefined
        const suffix = made && result !== target ? ` -> ${made}` : ''
        this.log(`${name}.${method}(${args.map((arg) => this.format(arg)).join(',')})${suffix}`)
      }
      return result === target ? proxy : result
    }
    const proxy: T = new Proxy(target, {
      get: (_, key) => {
        const value: unknown = Reflect.get(target, key, target)
        return typeof value === 'function' && typeof key === 'string' ? call(key, value as Method) : value
      },
      set: (_, key, value) => {
        this.log(`${name}.${String(key)} = ${this.format(value)}`)
        return Reflect.set(target, key, value, target)
      },
    })
    this.names.set(target, name)
    this.names.set(proxy, name)
    return proxy
  }
}

/** Image, rectangle, graphics or tilemap layer: one class, as only the state read by tests matters. */
export class FakeObject {
  visible = true
  depth = 0
  flipX = false
  destroyed = false
  width = 0
  height = 0
  stroke: number | null = null
  texture = { key: '' }
  readonly name: string
  x: number
  y: number
  frame: number
  private readonly textures: ReadonlySet<string>

  constructor(name: string, x: number, y: number, textures: ReadonlySet<string>, key?: string, frame = 0) {
    this.name = name
    this.x = x
    this.y = y
    this.frame = frame
    this.textures = textures
    if (key !== undefined) this.setTexture(key)
    this.frame = frame
  }

  setDepth(depth: number) { this.depth = depth; return this }
  setVisible(visible: boolean) { this.visible = visible; return this }
  setPosition(x: number, y: number) { this.x = x; this.y = y; return this }
  setFrame(frame: number) { this.frame = frame; return this }
  setScale() { return this }
  setFlipX(flipX: boolean) { this.flipX = flipX; return this }
  setSize(width: number, height: number) { this.width = width; this.height = height; return this }
  setStrokeStyle(_width: number, colour: number) { this.stroke = colour; return this }
  lineStyle() { return this }
  strokeCircle() { return this }
  destroy() { this.destroyed = true }

  setTexture(key: string) {
    if (!this.textures.has(key)) throw new Error(`no texture ${key}`)
    this.texture = { key }
    this.frame = 0
    return this
  }
}

interface Shown { scrollX: number; scrollY: number; zoom: number }

export class FakeCamera {
  scrollX = 0
  scrollY = 0
  zoom = 1
  visible = true
  readonly ignored = new Set<FakeObject>()
  readonly name: string
  readonly width: number
  readonly height: number
  private bounds: { x: number; y: number; width: number; height: number } | null = null
  private shown: Shown = { scrollX: 0, scrollY: 0, zoom: 1 }
  private readonly raw: (object: object) => FakeObject

  constructor(name: string, width: number, height: number, raw: (object: object) => FakeObject) {
    this.name = name
    this.width = width
    this.height = height
    this.raw = raw
  }

  setZoom(zoom: number) { this.zoom = zoom; return this }
  setVisible(visible: boolean) { this.visible = visible; return this }
  setScroll(x: number, y: number) { this.scrollX = x; this.scrollY = y; return this }
  ignore(object: object) { this.ignored.add(this.raw(object)); return this }

  setBounds(x: number, y: number, width: number, height: number) {
    this.bounds = { x, y, width, height }
    this.clamp()
    return this
  }

  centerOn(x: number, y: number) {
    this.setScroll(x - this.width / 2, y - this.height / 2)
    this.clamp()
    return this
  }

  getWorldPoint(x: number, y: number) {
    const { scrollX, scrollY, zoom } = this.shown
    return {
      x: scrollX + this.width / 2 + (x - this.width / 2) / zoom,
      y: scrollY + this.height / 2 + (y - this.height / 2) / zoom,
    }
  }

  /** The other way round: where on the screen the last frame shows a world point. */
  screenPoint(x: number, y: number) {
    const { scrollX, scrollY, zoom } = this.shown
    return {
      x: (x - scrollX - this.width / 2) * zoom + this.width / 2,
      y: (y - scrollY - this.height / 2) * zoom + this.height / 2,
    }
  }

  preRender() {
    this.clamp()
    this.shown = { scrollX: this.scrollX, scrollY: this.scrollY, zoom: this.zoom }
  }

  private clamp() {
    if (!this.bounds) return
    const axis = (scroll: number, view: number, start: number, length: number) => {
      const low = start + (view / this.zoom - view) / 2
      return Math.min(Math.max(low, low + length - view / this.zoom), Math.max(low, scroll))
    }
    const { x, y, width, height } = this.bounds
    this.scrollX = axis(this.scrollX, this.width, x, width)
    this.scrollY = axis(this.scrollY, this.height, y, height)
  }
}

interface Timer { due: number; run: () => void; remove: () => void }

export class FakePhaser {
  readonly recorder = new Recorder()
  /** Every game object ever made, in drawing order; a destroyed one stays, marked. */
  readonly objects: FakeObject[] = []
  /** Every camera, in drawing order; the first is the main one. */
  readonly cameraList: FakeCamera[] = []
  readonly scale = { width: 800, height: 600 }
  readonly activePointer = { x: 0, y: 0, isDown: false }
  private readonly keys = new Set<string>()
  private readonly handlers = new Map<string, { run: Method; context: unknown }[]>()
  private readonly raws = new WeakMap<object, FakeObject>()
  private timers: Timer[] = []
  private readonly clock = { now: 0, delayedCall: (ms: number, run: () => void) => this.delayedCall(ms, run) }

  /** What Phaser puts on a scene. Built after the constructor of `Phaser.Scene` starts. */
  plugins() {
    const { recorder } = this
    const main = this.camera()
    return {
      scale: this.scale,
      time: recorder.watch('time', this.clock),
      load: recorder.watch('load', { image: (key: string) => { this.keys.add(key) } }),
      input: recorder.watch('input', {
        activePointer: this.activePointer,
        on: (event: string, run: Method, context?: unknown) => {
          this.handlers.set(event, [...(this.handlers.get(event) ?? []), { run, context }])
        },
      }),
      cameras: recorder.watch('cameras', { main, add: (_x: number, _y: number, w: number, h: number) => this.camera(w, h) }),
      textures: recorder.watch('textures', this.textureManager()),
      add: recorder.watch('add', {
        image: (x: number, y: number, key: string, frame?: number) => this.object('image', x, y, key, frame),
        rectangle: (x: number, y: number, width: number, height: number) =>
          this.object('rectangle', x, y, undefined, 0, { width, height }),
        graphics: () => this.object('graphics', 0, 0),
      }),
      make: recorder.watch('make', { tilemap: () => this.tilemap() }),
    }
  }

  emit(event: string, ...args: unknown[]): void {
    for (const { run, context } of this.handlers.get(event) ?? []) run.apply(context, args)
  }

  /** Phaser runs due timers before the scene's `update`. */
  advance(ms: number): void {
    this.clock.now += ms
    const due = this.timers.filter((timer) => timer.due <= this.clock.now)
    this.timers = this.timers.filter((timer) => !due.includes(timer))
    for (const timer of due) timer.run()
  }

  render(): void {
    for (const camera of this.cameraList) camera.preRender()
  }

  private delayedCall(ms: number, run: () => void) {
    const timer: Timer = {
      due: this.clock.now + ms,
      run,
      remove: () => { this.timers = this.timers.filter((other) => other !== timer) },
    }
    this.timers.push(timer)
    return this.recorder.watch(this.recorder.numbered('timer'), timer)
  }

  private camera(width = this.scale.width, height = this.scale.height): FakeCamera {
    const name = this.recorder.numbered('camera')
    const camera = new FakeCamera(name, width, height, (object) => this.raws.get(object)!)
    this.cameraList.push(camera)
    return this.recorder.watch(name, camera)
  }

  private object(kind: string, x: number, y: number, key?: string, frame?: number, size = {}): FakeObject {
    const name = this.recorder.numbered(kind)
    const object = Object.assign(new FakeObject(name, x, y, this.keys, key, frame), size)
    this.objects.push(object)
    const proxy = this.recorder.watch(name, object)
    this.raws.set(proxy, object)
    return proxy
  }

  private tilemap() {
    return this.recorder.watch(this.recorder.numbered('tilemap'), {
      addTilesetImage: (name: string) => ({ name }),
      createLayer: () => this.object('layer', 0, 0),
      putTileAt: () => undefined,
    })
  }

  /** Logs which textures are made and when; the pixels are not drawn, `art.test.ts` covers the grids. */
  private textureManager() {
    const nothing = () => undefined
    return {
      exists: (key: string) => this.keys.has(key),
      get: (key: string) => ({ key, getSourceImage: () => ({}) }),
      createCanvas: (key: string) => {
        this.keys.add(key)
        return { getContext: () => ({ drawImage: nothing, fillRect: nothing }), add: nothing, refresh: nothing }
      },
    }
  }
}

const fakes = new WeakMap<object, FakePhaser>()

/** The fake behind a scene made with the module below. */
export const fakeOf = (scene: object): FakePhaser => fakes.get(scene)!

class Scene {
  readonly sceneKey: string

  constructor(key: string) {
    this.sceneKey = key
    const fake = new FakePhaser()
    fakes.set(this, fake)
    Object.assign(this, fake.plugins())
  }
}

/** What `import * as Phaser from 'phaser'` gives. The maths helpers are for code that needs them at runtime. */
export const phaserModule = {
  Scene,
  AUTO: 0,
  Scale: { RESIZE: 3 },
  Math: {
    Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
    Linear: (from: number, to: number, t: number) => (to - from) * t + from,
    Distance: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1) },
  },
}
