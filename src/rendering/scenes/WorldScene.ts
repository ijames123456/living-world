import * as Phaser from 'phaser'
import {
  getTile,
  listAnimals,
  listWolves,
  listHumans,
  listResources,
  listStructures,
  shelterOccupancy,
} from '../../simulation/selectors'
import { ART_SIZE } from '../art/pixels'
import { COMPOSED, EMPTY_BUSH, changedTreeTiles, notDrawn, shelterTile, terrainTile } from '../art/sprites'
import { ATLAS_KEY, SHEET_KEY, buildAtlas, countTexture } from '../art/textures'
import { CopyCameras } from './CopyCameras'
import { CreatureSprites } from './CreatureSprites'
import { DragTracker } from './DragTracker'
import { HumanSprites } from './HumanSprites'
import { centre, worldPixels } from './mapPixels'
import { tileAt } from './tileAt'
import { WheelSteps } from './WheelSteps'
import { DEPTH, TILE_PIXELS, type WorldView } from './worldView'

export { TILE_PIXELS, type WorldView }

/** Outline of the tile a tool would act on: allowed, refused. */
const HIGHLIGHT = { ok: 0xffffff, refused: 0xf43f5e }

/** The frame around a shelter the camera was sent to, and how long it stays. */
const FOCUS_FRAME = { colour: 0xfacc15, width: 3, ms: 2000 }

/** Atlas frames of an animal: standing, then its two steps. */
const DEER_FRAMES = [COMPOSED.deer, COMPOSED.deerStepA, COMPOSED.deerStepB]
const WOLF_FRAMES = [COMPOSED.wolf, COMPOSED.wolfStepA, COMPOSED.wolfStepB]

export class WorldScene extends Phaser.Scene {
  private readonly view: WorldView
  private readonly drawnStructures = new Set<string>()
  /** The `n/max` label on each shelter's roof, by structure id (D-080). */
  private readonly countLabels = new Map<string, Phaser.GameObjects.Image>()
  private readonly resourceImages = new Map<string, Phaser.GameObjects.Image>()
  private readonly copyCameras: CopyCameras
  private readonly humans: HumanSprites
  private readonly deer: CreatureSprites
  private readonly wolves: CreatureSprites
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
   * Creates the scene.
   *
   * @param view - What the scene reads from the app: the world, the zoom and the selection.
   */
  constructor(view: WorldView) {
    super('world')
    this.view = view
    this.copyCameras = new CopyCameras(this, view)
    this.humans = new HumanSprites(this, view, this.copyCameras)
    this.deer = new CreatureSprites(this, view, this.copyCameras, DEER_FRAMES)
    this.wolves = new CreatureSprites(this, view, this.copyCameras, WOLF_FRAMES)
  }

  /** Loads the art pack sheet before the scene starts. */
  preload(): void {
    this.load.image(SHEET_KEY, `${import.meta.env.BASE_URL}assets/tiny-town/tilemap_packed.png`)
  }

  /** Builds the atlas, the terrain, the camera copies and the selection markers once the assets are loaded. */
  create(): void {
    buildAtlas(this.textures)
    this.drawTerrain()
    this.copyCameras.setUp(this.terrainLayer)
    this.selectionRing = this.copyCameras.track(this.add.graphics().setDepth(DEPTH.selection))
    this.selectionRing.lineStyle(2, 0xffffff)
    this.selectionRing.strokeCircle(0, 0, TILE_PIXELS * 0.7)
    // Tracked like the ring, so on a joined map the copy cameras draw it and the terrain does not cover it.
    this.tileHighlight = this.copyCameras.track(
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

  /**
   * The view shows part of the map and starts on the first human. With hard edges it stays
   * inside the map; on a joined map (D-075) it has no bounds and scrolls on for ever.
   */
  private setUpCamera(): void {
    const camera = this.cameras.main
    const { map } = this.view.world
    const world = worldPixels(map)
    // Before `centerOn`: the bounds below depend on the zoom.
    camera.setZoom(this.view.zoom())
    if (!map.wrap) camera.setBounds(0, 0, world.width, world.height)
    // Not the mean of all positions: with humans spread over the map that point can show nobody.
    const first = listHumans(this.view.world)[0]
    if (first) camera.centerOn(centre(first.position.x), centre(first.position.y))
    this.copyCameras.align()
  }

  /**
   * The world position under a screen point, from the main camera: with copy cameras,
   * `pointer.worldX` belongs to the top one. Not folded; `tileAt` and `HumanSprites.selectNear` fold it.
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
    if (this.view.toolMode() === 'select' && this.humans.selectNear(point.x, point.y)) return
    const tile = tileAt(point.x, point.y, this.view.world.map, TILE_PIXELS)
    if (tile) this.view.pickTile(tile)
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
    this.deer.draw(listAnimals(this.view.world))
    this.wolves.draw(listWolves(this.view.world))
    this.humans.draw(this.selectionRing)
    this.showFocus()
    this.drawTileHighlight()
    this.copyCameras.align()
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
    const frame = (this.focusFrame ??= this.copyCameras.track(
      this.add.rectangle(0, 0, side, side).setDepth(DEPTH.selection).setStrokeStyle(FOCUS_FRAME.width, FOCUS_FRAME.colour),
    ))
    frame.setSize(side, side).setPosition(x, y).setVisible(true)
    this.focusTimer?.remove()
    this.focusTimer = this.time.delayedCall(FOCUS_FRAME.ms, () => frame.setVisible(false))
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
          this.copyCameras.track(this.add.image(x, y, ATLAS_KEY, shelterTile(dx, dy, size)).setDepth(DEPTH.structure))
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
    const image = this.copyCameras.track(this.add.image(x, y, ATLAS_KEY, 0).setDepth(DEPTH.label))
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
    const image = this.copyCameras.track(this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, 0).setDepth(DEPTH.resource))
    this.resourceImages.set(id, image)
    return image
  }
}
