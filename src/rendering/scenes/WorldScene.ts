import * as Phaser from 'phaser'
import type { Human, WorldState } from '../../simulation/engine/types'
import {
  getTile,
  isChild,
  isInside,
  listAnimals,
  listWolves,
  listHumans,
  listResources,
  listStructures,
  shelterOccupancy,
} from '../../simulation/selectors'
import { animationFor, barFill, facedTile, frameAt, walkStep, type AnimationDef } from '../art/animations'
import { ART_SIZE, type Facing } from '../art/pixels'
import {
  COMPOSED,
  EMPTY_BUSH,
  changedTreeTiles,
  facingOf,
  notDrawn,
  shelterTile,
  terrainTile,
} from '../art/sprites'
import {
  ATLAS_KEY,
  SHEET_KEY,
  barTexture,
  buildAtlas,
  countTexture,
  humanFrame,
  humanTexture,
  iconTexture,
  poseFrame,
} from '../art/textures'
import { followCreature, turnedLeft, type CreatureMotion } from './creatureMotion'
import { DragTracker } from './DragTracker'
import { tileAt } from './tileAt'
import { wrapAxis } from '../../shared/utils/grid'
import { WheelSteps } from './WheelSteps'
import { copyInView, copyOffsets, interpolate, unwrapNear, wrappedDistance } from './wrapView'

export const TILE_PIXELS = ART_SIZE

/**
 * `value` folded into -1 tile (included) to `length` less 1 tile (excluded).
 *
 * @param value - A pixel coordinate.
 * @param length - The length of the map in pixels along that axis.
 * @returns The folded coordinate.
 */
const foldBefore = (value: number, length: number) => wrapAxis(value + TILE_PIXELS, length) - TILE_PIXELS

/** What the scene needs from the application. */
export interface WorldView {
  readonly world: WorldState
  selectedHumanId(): string | null
  selectHuman(id: string): void
  /** True while the camera should stay on the selected human. */
  isFollowing(): boolean
  setFollowing(following: boolean): void
  /** A square of tiles to centre on, once; null when nothing was asked. */
  takeFocus(): { pos: { x: number; y: number }; size: number } | null
  /** Camera zoom level. */
  zoom(): number
  zoomIn(): void
  zoomOut(): void
  previousPosition(id: string): { x: number; y: number } | undefined
  /** Progress towards the next tick, 0..1. */
  alpha(): number
  /** `select` picks humans and bushes; any other tool acts on tiles (V2.1, D-078). */
  toolMode(): string
  /** Whether the current tool can act on the tile under the pointer; null when off the map. */
  checkTile(tile: { x: number; y: number } | null): boolean
  pickTile(tile: { x: number; y: number }): void
}

/** How far a sprite may reach past the copy that draws it, in pixels. */
const COPY_MARGIN = 2 * TILE_PIXELS

/**
 * Finds the middle of a tile.
 *
 * @param tile - The tile coordinate.
 * @returns The middle in world pixels.
 */
const centre = (tile: number) => (tile + 0.5) * TILE_PIXELS

/** How far above a human's middle its activity icon sits, and how far below its progress bar. */
const ICON_RISE = 0.75 * TILE_PIXELS
const BAR_DROP = 0.6 * TILE_PIXELS

/** Outline of the tile a tool would act on: allowed, refused. */
const HIGHLIGHT = { ok: 0xffffff, refused: 0xf43f5e }

/** The frame around a shelter the camera was sent to, and how long it stays. */
const FOCUS_FRAME = { colour: 0xfacc15, width: 3, ms: 2000 }

/** Drawing order: terrain is 0. */
const DEPTH = { structure: 1, resource: 2, animal: 3, selection: 4, human: 5, label: 6 }

/** Atlas frames of an animal: standing, then its two steps. */
const DEER_FRAMES = [COMPOSED.deer, COMPOSED.deerStepA, COMPOSED.deerStepB]
const WOLF_FRAMES = [COMPOSED.wolf, COMPOSED.wolfStepA, COMPOSED.wolfStepB]

interface CreatureSprite {
  readonly image: Phaser.GameObjects.Image
  motion: CreatureMotion
}

interface HumanSprite {
  readonly image: Phaser.GameObjects.Image
  /** What it is doing, over its head. */
  readonly icon: Phaser.GameObjects.Image
  /** Building progress, under its feet. */
  readonly bar: Phaser.GameObjects.Image
  facing: Facing
}

/** A camera that draws one copy of a joined map (D-075), `dx` and `dy` world lengths along. */
interface CopyCamera {
  readonly camera: Phaser.Cameras.Scene2D.Camera
  readonly dx: number
  readonly dy: number
}

export class WorldScene extends Phaser.Scene {
  private readonly view: WorldView
  private readonly drawnStructures = new Set<string>()
  /** The `n/max` label on each shelter's roof, by structure id (D-080). */
  private readonly countLabels = new Map<string, Phaser.GameObjects.Image>()
  private readonly resourceImages = new Map<string, Phaser.GameObjects.Image>()
  private readonly humanSprites = new Map<string, HumanSprite>()
  private readonly animalSprites = new Map<string, CreatureSprite>()
  private readonly wolfSprites = new Map<string, CreatureSprite>()
  /**
   * Tile indices drawn as trees; a felled one is redrawn as grass (D-073). The one terrain layer
   * is drawn by every terrain camera, so a redraw shows in every copy of a joined map.
   */
  private readonly treeTiles = new Set<number>()
  private terrainMap!: Phaser.Tilemaps.Tilemap
  private terrainLayer!: Phaser.GameObjects.GameObject
  private terrainTick = -1
  private selectionRing!: Phaser.GameObjects.Graphics
  private tileHighlight!: Phaser.GameObjects.Rectangle
  private focusFrame?: Phaser.GameObjects.Rectangle
  private focusTimer?: Phaser.Time.TimerEvent
  /** False once the pointer leaves the canvas, e.g. onto a panel. */
  private hovering = false
  private readonly drag = new DragTracker()
  private readonly wheel = new WheelSteps()
  /**
   * On a joined map (D-075) the main camera draws the terrain at the folded scroll and these
   * draw the copies beside it: further terrain cameras first, then one camera per copy for
   * everything else, so that no copy's terrain covers a sprite of another. Empty otherwise.
   */
  private readonly terrainCopies: CopyCamera[] = []
  private readonly objectCopies: CopyCamera[] = []
  /** Both lists together, joined once so that the per-frame alignment allocates nothing. */
  private copies: CopyCamera[] = []

  /**
   * Creates the scene.
   *
   * @param view - What the scene reads from the app: the world, the zoom and the selection.
   */
  constructor(view: WorldView) {
    super('world')
    this.view = view
  }

  /** Loads the art pack sheet before the scene starts. */
  preload(): void {
    this.load.image(SHEET_KEY, `${import.meta.env.BASE_URL}assets/tiny-town/tilemap_packed.png`)
  }

  /** Builds the atlas, the terrain, the camera copies and the selection markers once the assets are loaded. */
  create(): void {
    buildAtlas(this.textures)
    this.drawTerrain()
    this.setUpCopies()
    this.selectionRing = this.track(this.add.graphics().setDepth(DEPTH.selection))
    this.selectionRing.lineStyle(2, 0xffffff)
    this.selectionRing.strokeCircle(0, 0, TILE_PIXELS * 0.7)
    // Tracked like the ring, so on a joined map the copy cameras draw it and the terrain does not cover it.
    this.tileHighlight = this.track(
      this.add.rectangle(0, 0, TILE_PIXELS, TILE_PIXELS).setDepth(DEPTH.selection).setVisible(false),
    )
    this.setUpCamera()
    this.input.on('gameout', () => (this.hovering = false))
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.hovering = true
      this.drag.start(pointer.x, pointer.y)
    })
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.hovering = true
      if (!pointer.isDown) return
      const { dx, dy } = this.drag.move(pointer.x, pointer.y)
      if (this.drag.pastClick) this.view.setFollowing(false)
      const camera = this.cameras.main
      camera.scrollX -= dx / camera.zoom
      camera.scrollY -= dy / camera.zoom
    })
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.drag.end()) this.click(this.pointerWorld(pointer))
    })
    this.input.on('pointerupoutside', () => this.drag.end())
    this.input.on('wheel', (_pointer: unknown, _over: unknown, _deltaX: number, deltaY: number) => {
      const step = this.wheel.step(deltaY, this.time.now)
      if (step > 0) this.view.zoomIn()
      if (step < 0) this.view.zoomOut()
    })
  }

  /** Whether the edges of the map are joined. */
  private get wrap(): boolean {
    return this.view.world.map.wrap
  }

  /** The map's size in pixels. */
  private get worldPixels(): { width: number; height: number } {
    const { map } = this.view.world
    return { width: map.width * TILE_PIXELS, height: map.height * TILE_PIXELS }
  }

  /**
   * The view shows part of the map and starts on the first human. With hard edges it stays
   * inside the map; on a joined map (D-075) it has no bounds and scrolls on for ever.
   */
  private setUpCamera(): void {
    const camera = this.cameras.main
    const world = this.worldPixels
    // Before `centerOn`: the bounds below depend on the zoom.
    camera.setZoom(this.view.zoom())
    if (!this.wrap) camera.setBounds(0, 0, world.width, world.height)
    // Not the mean of all positions: with humans spread over the map that point can show nobody.
    const first = listHumans(this.view.world)[0]
    if (first) camera.centerOn(centre(first.position.x), centre(first.position.y))
    this.alignCopies()
  }

  /**
   * On a joined map, adds the cameras that draw the copies beside the main one: enough to cover
   * the widest view the screen allows, so a resize never needs more. Cameras made here draw in
   * order after the main one: terrain copies, then the object copies.
   */
  private setUpCopies(): void {
    if (!this.wrap) return
    const world = this.worldPixels
    const { width, height } = this.scale
    const widest = Math.max(width, globalThis.screen?.width ?? 0)
    const tallest = Math.max(height, globalThis.screen?.height ?? 0)
    const offsets: { dx: number; dy: number }[] = []
    for (const dy of copyOffsets(tallest, world.height)) {
      for (const dx of copyOffsets(widest, world.width)) offsets.push({ dx, dy })
    }
    const terrain = this.terrainLayer
    /**
     * Adds one camera over the whole canvas.
     *
     * @returns The new camera, the size of the screen.
     */
    const add = () => this.cameras.add(0, 0, width, height)
    for (const { dx, dy } of offsets) {
      if (dx !== 0 || dy !== 0) this.terrainCopies.push({ camera: add(), dx, dy })
    }
    for (const { dx, dy } of offsets) {
      const camera = add()
      camera.ignore(terrain)
      this.objectCopies.push({ camera, dx, dy })
    }
    this.copies = [...this.terrainCopies, ...this.objectCopies]
  }

  /**
   * Keeps a game object other than the terrain out of the terrain cameras.
   *
   * @param object - The game object.
   * @returns The same object.
   */
  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    if (this.objectCopies.length === 0) return object
    this.cameras.main.ignore(object)
    for (const { camera } of this.terrainCopies) camera.ignore(object)
    return object
  }

  /**
   * Folds the main camera's scroll back onto the map and lines every copy camera up beside it,
   * so the view scrolls on for ever and the seam never shows. A fold moves the scroll by a whole
   * world length, which draws exactly the same picture. A copy the view does not reach is hidden:
   * Phaser draws every sprite for every visible camera, seen or not.
   */
  private alignCopies(): void {
    if (this.objectCopies.length === 0) return
    const main = this.cameras.main
    const world = this.worldPixels
    main.scrollX = wrapAxis(main.scrollX, world.width)
    main.scrollY = wrapAxis(main.scrollY, world.height)
    for (const { camera, dx, dy } of this.copies) {
      camera.setScroll(main.scrollX - dx * world.width, main.scrollY - dy * world.height)
      camera.setZoom(main.zoom)
      camera.setVisible(
        copyInView(dx, main.scrollX, main.width, main.zoom, world.width, COPY_MARGIN) &&
          copyInView(dy, main.scrollY, main.height, main.zoom, world.height, COPY_MARGIN),
      )
    }
  }

  /**
   * A sprite's pixel position folded back onto a joined map; unchanged with hard edges. It is
   * folded into one tile before the start to one tile before the end, so that no sprite reaches
   * past the far edge: the copy cameras only add world lengths, and a sprite hanging over the
   * near edge is drawn by the copy beside it.
   *
   * @param x - The x position in world pixels.
   * @param y - The y position in world pixels.
   * @returns The folded position.
   */
  private fold(x: number, y: number): { x: number; y: number } {
    if (!this.wrap) return { x, y }
    const world = this.worldPixels
    return { x: foldBefore(x, world.width), y: foldBefore(y, world.height) }
  }

  /**
   * The world position under a screen point, from the main camera: with copy cameras,
   * `pointer.worldX` belongs to the top one. Not folded; `tileAt` and `selectNear` fold it.
   *
   * @param point - The screen position.
   * @returns The world position in pixels.
   */
  private pointerWorld({ x, y }: { x: number; y: number }): { x: number; y: number } {
    const point = this.cameras.main.getWorldPoint(x, y)
    return { x: point.x, y: point.y }
  }

  /**
   * With the select tool a human wins over the tile under it; other tools act on the tile.
   *
   * @param point - The position clicked, in world pixels.
   */
  private click(point: { x: number; y: number }): void {
    if (this.view.toolMode() === 'select' && this.selectNear(point.x, point.y)) return
    const tile = tileAt(point.x, point.y, this.view.world.map, TILE_PIXELS)
    if (tile) this.view.pickTile(tile)
  }

  /**
   * Selects the human nearest to a world position, if one is within a tile. Says whether it did.
   *
   * @param worldX - The x position in world pixels.
   * @param worldY - The y position in world pixels.
   * @returns True when a human was selected.
   */
  private selectNear(worldX: number, worldY: number): boolean {
    const point = this.fold(worldX, worldY)
    // Hit areas of neighbours overlap, so take the nearest human.
    /**
     * Measures how far a human is drawn from the clicked point.
     *
     * @param human - The human.
     * @returns The distance in pixels.
     */
    const offset = (human: Human) => wrappedDistance(point, this.drawnPosition(human), this.worldPixels, this.wrap)
    // A human inside a shelter is not on the map to be clicked; the character bar selects it.
    const inView = listHumans(this.view.world).filter((human) => !isInside(this.view.world, human))
    inView.sort((a, b) => offset(a) - offset(b))
    const nearest = inView[0]
    if (!nearest || offset(nearest) > TILE_PIXELS) return false
    this.view.selectHuman(nearest.id)
    return true
  }

  /** Checked every frame: the world can change under a pointer that does not move. */
  private drawTileHighlight(): void {
    const tile = this.hoveredTile()
    const ok = this.view.checkTile(tile)
    this.tileHighlight.setVisible(tile !== null)
    if (!tile) return
    this.tileHighlight
      .setPosition(centre(tile.x), centre(tile.y))
      .setStrokeStyle(2, ok ? HIGHLIGHT.ok : HIGHLIGHT.refused)
  }

  /**
   * Finds the tile under the pointer while a tool other than select is active.
   *
   * @returns The tile position, or null when there is no tool, no hover or the pointer is off the map.
   */
  private hoveredTile(): { x: number; y: number } | null {
    if (!this.hovering || this.view.toolMode() === 'select') return null
    const point = this.pointerWorld(this.input.activePointer)
    return tileAt(point.x, point.y, this.view.world.map, TILE_PIXELS)
  }

  /** Redraws the world every frame: zoom, terrain, structures, counts, resources, animals, wolves, humans, highlight and copies. */
  update(): void {
    this.cameras.main.setZoom(this.view.zoom())
    this.updateTerrain()
    this.drawStructures()
    this.updateCounts()
    this.drawResources()
    this.drawCreatures(this.animalSprites, listAnimals(this.view.world), DEER_FRAMES)
    this.drawCreatures(this.wolfSprites, listWolves(this.view.world), WOLF_FRAMES)
    this.drawHumans()
    this.showFocus()
    this.drawTileHighlight()
    this.alignCopies()
  }

  /** Centres the camera on a shelter the panel asked for and frames it for a moment. */
  private showFocus(): void {
    const focus = this.view.takeFocus()
    if (!focus) return
    const side = focus.size * TILE_PIXELS
    const x = focus.pos.x * TILE_PIXELS + side / 2
    const y = focus.pos.y * TILE_PIXELS + side / 2
    this.cameras.main.centerOn(x, y)
    // Tracked like the tile highlight, so the copies of a joined map draw it too.
    const frame = (this.focusFrame ??= this.track(
      this.add.rectangle(0, 0, side, side).setDepth(DEPTH.selection).setStrokeStyle(FOCUS_FRAME.width, FOCUS_FRAME.colour),
    ))
    frame.setSize(side, side).setPosition(x, y).setVisible(true)
    this.focusTimer?.remove()
    this.focusTimer = this.time.delayedCall(FOCUS_FRAME.ms, () => frame.setVisible(false))
  }

  /** Draws every human, drops the sprites of those gone, and keeps the selection ring and the camera on the selected human. */
  private drawHumans(): void {
    const alpha = this.view.alpha()
    const gone = new Set(this.humanSprites.keys())
    let selected = false
    for (const human of listHumans(this.view.world)) {
      gone.delete(human.id)
      const hidden = isInside(this.view.world, human)
      const { x, y } = hidden ? this.shelterCentre(human) : this.drawnPosition(human)
      this.drawHuman(human, this.humanSprite(human), { x, y }, hidden, alpha)
      if (human.id !== this.view.selectedHumanId()) continue
      // A human inside a shelter has no ring; the camera stays with its shelter.
      selected = !hidden
      this.selectionRing.setPosition(x, y)
      if (this.view.isFollowing()) this.cameras.main.centerOn(x, y)
    }
    this.selectionRing.setVisible(selected)
    for (const id of gone) {
      const { image, icon, bar } = this.humanSprites.get(id)!
      for (const object of [image, icon, bar]) object.destroy()
      this.humanSprites.delete(id)
    }
  }

  /**
   * The middle of the shelter a hidden human rests in.
   *
   * @param human - A human inside a shelter.
   * @returns The centre of the shelter, in world pixels.
   */
  private shelterCentre(human: Human): { x: number; y: number } {
    const { pos, size } = this.view.world.structures[human.activity.targetId!]!
    return { x: (pos.x + size / 2) * TILE_PIXELS, y: (pos.y + size / 2) * TILE_PIXELS }
  }

  /**
   * Places one human sprite and sets its facing, frame, animation icon and progress bar.
   *
   * @param human - The human.
   * @param sprite - The sprite of that human.
   * @param position - The centre to draw at, in world pixels.
   * @param hidden - Whether the human is inside a shelter.
   * @param alpha - How far between the last and the current tick the picture is, from 0 to 1.
   */
  private drawHuman(
    human: Human,
    sprite: HumanSprite,
    { x, y }: { x: number; y: number },
    hidden: boolean,
    alpha: number,
  ): void {
    const from = this.view.previousPosition(human.id) ?? human.position
    const moving = from.x !== human.position.x || from.y !== human.position.y
    const animation = hidden ? null : animationFor(this.view.world, human, moving)
    sprite.facing = this.facing(human, sprite.facing, from, animation)
    sprite.image.setVisible(!hidden).setPosition(x, y)
    sprite.icon.setVisible(animation !== null)
    sprite.bar.setVisible(animation?.progress === true)
    if (!animation) {
      sprite.image.setFrame(humanFrame(sprite.facing, walkStep(moving, alpha, human.position)))
      return
    }
    const { pose, icon } = frameAt(animation, this.time.now)
    sprite.image.setFrame(pose === 'stand' ? humanFrame(sprite.facing, 0) : poseFrame(sprite.facing, pose))
    sprite.icon.setTexture(iconTexture(this.textures, icon)).setPosition(x, y - ICON_RISE)
    if (!animation.progress) return
    const filled = barFill(human.activity.workTicks, this.view.world.config.actions.buildWorkTicks)
    sprite.bar.setTexture(barTexture(this.textures, filled)).setPosition(x, y + BAR_DROP)
  }

  /**
   * The way it last walked, or towards what it works on.
   *
   * @param human - The human.
   * @param previous - The facing so far.
   * @param from - The position in the previous tick.
   * @param animation - The animation playing, or null.
   * @returns The facing to draw.
   */
  private facing(human: Human, previous: Facing, from: Human['position'], animation: AnimationDef | null): Facing {
    const faced = animation && facedTile(this.view.world, human, animation.face)
    const start = faced ? human.position : from
    // A step, or a look, across the seam of a joined map goes the short way, not across the map.
    const to = unwrapNear(start, faced ?? human.position, this.view.world.map, this.wrap)
    return facingOf(start, to, previous)
  }

  /**
   * Gets the sprite of a human, making it on first use and changing its sheet when the human grows up.
   *
   * @param human - The human.
   * @returns The sprite.
   */
  private humanSprite(human: Human): HumanSprite {
    const { id, identity, life } = human
    const key = humanTexture(this.textures, identity.appearance.colour, life?.sex, isChild(this.view.world, human))
    const existing = this.humanSprites.get(id)
    if (existing) {
      // A child grows up in place: the sheet changes, the frame is set again by `drawHuman`.
      if (existing.image.texture.key !== key) existing.image.setTexture(key)
      return existing
    }
    const image = this.track(this.add.image(0, 0, key, 0).setDepth(DEPTH.human))
    /**
     * Makes a hidden label-depth image, used for the icon and the bar.
     *
     * @returns The new hidden image.
     */
    const overlay = () =>
      this.track(this.add.image(0, 0, ATLAS_KEY, 0).setDepth(DEPTH.label).setVisible(false))
    const sprite: HumanSprite = { image, icon: overlay(), bar: overlay(), facing: 'down' }
    this.humanSprites.set(id, sprite)
    return sprite
  }

  /**
   * Draws deer or wolves: each slides from tile to tile, steps on the way and faces the way it
   * last moved sideways. One no longer in the world, such as a hunted deer (T-031d), is removed.
   *
   * @param sprites - The sprites of this kind already made, by id.
   * @param creatures - The creatures now in the world.
   * @param frames - The atlas frames: standing, then the two steps.
   */
  private drawCreatures(
    sprites: Map<string, CreatureSprite>,
    creatures: readonly { id: string; pos: { x: number; y: number } }[],
    frames: readonly number[],
  ): void {
    const gone = new Set(sprites.keys())
    for (const { id, pos } of creatures) {
      gone.delete(id)
      this.drawCreature(this.creatureSprite(sprites, id, pos, frames[0]!), pos, frames)
    }
    for (const id of gone) {
      sprites.get(id)!.image.destroy()
      sprites.delete(id)
    }
  }

  /**
   * Places one animal and sets its frame and the side it faces.
   *
   * @param sprite - The sprite of that animal.
   * @param pos - The tile it is on.
   * @param frames - The atlas frames: standing, then the two steps.
   */
  private drawCreature(sprite: CreatureSprite, pos: { x: number; y: number }, frames: readonly number[]): void {
    const { map, tick } = this.view.world
    sprite.image.setFlipX(turnedLeft(sprite.motion.to, pos, sprite.image.flipX, map))
    sprite.motion = followCreature(sprite.motion, pos, tick, map)
    const { from, to } = sprite.motion
    const moving = sprite.motion.tick === tick && (from.x !== to.x || from.y !== to.y)
    const alpha = moving ? this.view.alpha() : 1
    const { x, y } = this.between(from, to, alpha)
    sprite.image.setPosition(x, y).setFrame(frames[walkStep(moving, alpha, to)]!)
  }

  /**
   * Gets the sprite of an animal, making it on first use.
   *
   * @param sprites - The sprites already made, by id.
   * @param id - The creature id.
   * @param pos - The tile position.
   * @param frame - The atlas frame to start with.
   * @returns The sprite.
   */
  private creatureSprite(
    sprites: Map<string, CreatureSprite>,
    id: string,
    pos: { x: number; y: number },
    frame: number,
  ): CreatureSprite {
    const existing = sprites.get(id)
    if (existing) return existing
    const image = this.track(this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, frame))
    const { map, tick } = this.view.world
    const sprite = { image: image.setDepth(DEPTH.animal), motion: followCreature(undefined, pos, tick, map) }
    sprites.set(id, sprite)
    return sprite
  }

  /**
   * Pixel position, interpolated between the last two ticks. On a joined map it moves the short
   * way across the seam and is folded back onto the map.
   *
   * @param human - The human.
   * @returns The centre to draw at, in world pixels.
   */
  private drawnPosition({ id, position }: Human): { x: number; y: number } {
    return this.between(this.view.previousPosition(id) ?? position, position, this.view.alpha())
  }

  /**
   * The pixel position part of the way from one tile to another.
   *
   * @param from - The tile left.
   * @param to - The tile gone to.
   * @param alpha - How far along, from 0 to 1.
   * @returns The centre to draw at, in world pixels.
   */
  private between(from: { x: number; y: number }, to: { x: number; y: number }, alpha: number): { x: number; y: number } {
    const { map } = this.view.world
    return this.fold(
      centre(interpolate(from.x, to.x, alpha, map.width, this.wrap)),
      centre(interpolate(from.y, to.y, alpha, map.height, this.wrap)),
    )
  }

  /**
   * Terrain is one tilemap layer built once; only visible tiles are drawn. The only change is a
   * felled tree turning into grass (D-073), which `updateTerrain` redraws.
   */
  private drawTerrain(): void {
    const { map } = this.view.world
    map.tiles.forEach((tile, index) => {
      if (tile === 'tree') this.treeTiles.add(index)
    })
    const data = Array.from({ length: map.height }, (_, y) =>
      Array.from({ length: map.width }, (_, x) => terrainTile(getTile(map, x, y), x, y)),
    )
    const tilemap = this.make.tilemap({ data, tileWidth: ART_SIZE, tileHeight: ART_SIZE })
    const tileset = tilemap.addTilesetImage(ATLAS_KEY, ATLAS_KEY, ART_SIZE, ART_SIZE)!
    this.terrainLayer = tilemap.createLayer(0, tileset, 0, 0)!
    this.terrainMap = tilemap
  }

  /** Redraws trees felled since the last tick drawn. Checked once per tick, not per frame. */
  private updateTerrain(): void {
    const { map, tick } = this.view.world
    if (tick === this.terrainTick) return
    this.terrainTick = tick
    for (const index of changedTreeTiles(this.treeTiles, map.tiles)) {
      const x = index % map.width
      const y = (index - x) / map.width
      this.terrainMap.putTileAt(terrainTile(map.tiles[index]!, x, y), x, y)
    }
  }

  /** Humans build shelters (T-030b). Structures are only added, never moved or removed. */
  private drawStructures(): void {
    for (const { id, pos, size } of notDrawn(listStructures(this.view.world), this.drawnStructures)) {
      this.drawnStructures.add(id)
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          const x = centre(pos.x + dx)
          const y = centre(pos.y + dy)
          this.track(this.add.image(x, y, ATLAS_KEY, shelterTile(dx, dy, size)).setDepth(DEPTH.structure))
        }
      }
    }
  }

  /** How many rest in each shelter, over its roof. Every frame: a command changes it while paused. */
  private updateCounts(): void {
    const { world } = this.view
    const occupancy = shelterOccupancy(world)
    for (const { id, pos, size } of listStructures(world)) {
      const { inside, capacity } = occupancy[id]!
      const key = countTexture(this.textures, inside, capacity)
      this.countLabel(id, (pos.x + size / 2) * TILE_PIXELS, centre(pos.y)).setTexture(key)
    }
  }

  /**
   * Gets the count label of a stack, making it on first use.
   *
   * @param id - The id of what the label counts.
   * @param x - The x position in world pixels.
   * @param y - The y position in world pixels.
   * @returns The image.
   */
  private countLabel(id: string, x: number, y: number): Phaser.GameObjects.Image {
    const existing = this.countLabels.get(id)
    if (existing) return existing
    const image = this.track(this.add.image(x, y, ATLAS_KEY, 0).setDepth(DEPTH.label))
    this.countLabels.set(id, image)
    return image
  }

  /** Bushes change: an emptied bush loses its berries. */
  private drawResources(): void {
    for (const resource of listResources(this.view.world)) {
      if (resource.kind !== 'food') continue
      const frame = resource.amount > 0 ? COMPOSED.berryBush : EMPTY_BUSH
      this.resourceImage(resource.id, resource.pos).setFrame(frame)
    }
  }

  /**
   * Gets the image of a resource, making it on first use.
   *
   * @param id - The resource id.
   * @param pos - The tile position.
   * @returns The image.
   */
  private resourceImage(id: string, pos: { x: number; y: number }): Phaser.GameObjects.Image {
    const existing = this.resourceImages.get(id)
    if (existing) return existing
    const image = this.track(this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, 0).setDepth(DEPTH.resource))
    this.resourceImages.set(id, image)
    return image
  }
}
