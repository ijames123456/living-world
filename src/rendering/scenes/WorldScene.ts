import * as Phaser from 'phaser'
import type { Human, WorldState } from '../../simulation/engine/types'
import { getTile, listAnimals, listHumans, listResources, listStructures, shelterOccupancy } from '../../simulation/selectors'
import { ART_SIZE, WALK_FRAMES, type Facing } from '../art/pixels'
import {
  COMPOSED,
  EMPTY_BUSH,
  changedTreeTiles,
  facingOf,
  notDrawn,
  shelterTile,
  terrainTile,
} from '../art/sprites'
import { ATLAS_KEY, SHEET_KEY, buildAtlas, countTexture, humanFrame, humanTexture } from '../art/textures'
import { DragTracker } from './DragTracker'
import { axisDelta, wrapAxis } from '../../shared/utils/grid'
import { copyOffsets, interpolate, unwrapNear, wrappedDistance } from './wrapView'

export const TILE_PIXELS = ART_SIZE

/** `value` folded into -1 tile (included) to `length` less 1 tile (excluded). */
const foldBefore = (value: number, length: number) => wrapAxis(value + TILE_PIXELS, length) - TILE_PIXELS

/** What the scene needs from the application. */
export interface WorldView {
  readonly world: WorldState
  selectedHumanId(): string | null
  selectHuman(id: string): void
  /** True while the camera should stay on the selected human. */
  isFollowing(): boolean
  setFollowing(following: boolean): void
  previousPosition(id: string): { x: number; y: number } | undefined
  /** Progress towards the next tick, 0..1. */
  alpha(): number
}

const centre = (tile: number) => (tile + 0.5) * TILE_PIXELS

/** Drawing order: terrain is 0. */
const DEPTH = { structure: 1, resource: 2, animal: 3, selection: 4, human: 5, label: 6 }

interface HumanSprite {
  readonly image: Phaser.GameObjects.Image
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
  /** The `n/max` label on each shelter's roof, by structure id (D-077). */
  private readonly countLabels = new Map<string, Phaser.GameObjects.Image>()
  private countTick = -1
  private readonly resourceImages = new Map<string, Phaser.GameObjects.Image>()
  private readonly humanSprites = new Map<string, HumanSprite>()
  private readonly animalImages = new Map<string, Phaser.GameObjects.Image>()
  /**
   * Tile indices drawn as trees; a felled one is redrawn as grass (D-073). The one terrain layer
   * is drawn by every terrain camera, so a redraw shows in every copy of a joined map.
   */
  private readonly treeTiles = new Set<number>()
  private terrainMap!: Phaser.Tilemaps.Tilemap
  private terrainLayer!: Phaser.GameObjects.GameObject
  private terrainTick = -1
  private selectionRing!: Phaser.GameObjects.Graphics
  private readonly drag = new DragTracker()
  /**
   * On a joined map (D-075) the main camera draws the terrain at the folded scroll and these
   * draw the copies beside it: further terrain cameras first, then one camera per copy for
   * everything else, so that no copy's terrain covers a sprite of another. Empty otherwise.
   */
  private readonly terrainCopies: CopyCamera[] = []
  private readonly objectCopies: CopyCamera[] = []
  /** Both lists together, joined once so that the per-frame alignment allocates nothing. */
  private copies: CopyCamera[] = []

  constructor(view: WorldView) {
    super('world')
    this.view = view
  }

  preload(): void {
    this.load.image(SHEET_KEY, `${import.meta.env.BASE_URL}assets/tiny-town/tilemap_packed.png`)
  }

  create(): void {
    buildAtlas(this.textures)
    this.drawTerrain()
    this.setUpCopies()
    this.selectionRing = this.track(this.add.graphics().setDepth(DEPTH.selection))
    this.selectionRing.lineStyle(2, 0xffffff)
    this.selectionRing.strokeCircle(0, 0, TILE_PIXELS * 0.7)
    this.setUpCamera()
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.drag.start(pointer.x, pointer.y))
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return
      const { dx, dy } = this.drag.move(pointer.x, pointer.y)
      if (this.drag.pastClick) this.view.setFollowing(false)
      const camera = this.cameras.main
      camera.scrollX -= dx / camera.zoom
      camera.scrollY -= dy / camera.zoom
    })
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      // From the main camera: with copy cameras, `pointer.worldX` belongs to the top one.
      const { x, y } = this.cameras.main.getWorldPoint(pointer.x, pointer.y)
      if (this.drag.end()) this.selectNear(x, y)
    })
    this.input.on('pointerupoutside', () => this.drag.end())
  }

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

  /** Keeps a game object other than the terrain out of the terrain cameras. */
  private track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    if (this.objectCopies.length === 0) return object
    this.cameras.main.ignore(object)
    for (const { camera } of this.terrainCopies) camera.ignore(object)
    return object
  }

  /**
   * Folds the main camera's scroll back onto the map and lines every copy camera up beside it,
   * so the view scrolls on for ever and the seam never shows. A fold moves the scroll by a whole
   * world length, which draws exactly the same picture.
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
    }
  }

  /**
   * A sprite's pixel position folded back onto a joined map; unchanged with hard edges. It is
   * folded into one tile before the start to one tile before the end, so that no sprite reaches
   * past the far edge: the copy cameras only add world lengths, and a sprite hanging over the
   * near edge is drawn by the copy beside it.
   */
  private fold(x: number, y: number): { x: number; y: number } {
    if (!this.wrap) return { x, y }
    const world = this.worldPixels
    return { x: foldBefore(x, world.width), y: foldBefore(y, world.height) }
  }

  /** Selects the human nearest to a world position, if one is within a tile. */
  private selectNear(worldX: number, worldY: number): void {
    const point = this.fold(worldX, worldY)
    // Hit areas of neighbours overlap, so take the nearest human.
    const offset = (human: Human) => wrappedDistance(point, this.drawnPosition(human), this.worldPixels, this.wrap)
    const nearest = listHumans(this.view.world).sort((a, b) => offset(a) - offset(b))[0]
    if (nearest && offset(nearest) <= TILE_PIXELS) this.view.selectHuman(nearest.id)
  }

  update(): void {
    this.updateTerrain()
    this.drawStructures()
    this.updateCounts()
    this.drawResources()
    this.drawAnimals()
    this.drawHumans()
    this.alignCopies()
  }

  private drawHumans(): void {
    const alpha = this.view.alpha()
    const gone = new Set(this.humanSprites.keys())
    let selected = false
    for (const human of listHumans(this.view.world)) {
      gone.delete(human.id)
      const { x, y } = this.drawnPosition(human)
      const sprite = this.humanSprite(human)
      const from = this.view.previousPosition(human.id) ?? human.position
      const moving = from.x !== human.position.x || from.y !== human.position.y
      // A step across the seam of a joined map faces the way it went, not across the map.
      const to = unwrapNear(from, human.position, this.view.world.map, this.wrap)
      sprite.facing = facingOf(from, to, sprite.facing)
      const step = moving ? Math.floor(alpha * WALK_FRAMES) % WALK_FRAMES : 0
      sprite.image.setPosition(x, y).setFrame(humanFrame(sprite.facing, step))
      if (human.id !== this.view.selectedHumanId()) continue
      selected = true
      this.selectionRing.setPosition(x, y)
      if (this.view.isFollowing()) this.cameras.main.centerOn(x, y)
    }
    this.selectionRing.setVisible(selected)
    for (const id of gone) {
      this.humanSprites.get(id)!.image.destroy()
      this.humanSprites.delete(id)
    }
  }

  private humanSprite({ id, identity }: Human): HumanSprite {
    const existing = this.humanSprites.get(id)
    if (existing) return existing
    const key = humanTexture(this.textures, identity.appearance.colour)
    const image = this.track(this.add.image(0, 0, key, 0).setDepth(DEPTH.human))
    const sprite: HumanSprite = { image, facing: 'down' }
    this.humanSprites.set(id, sprite)
    return sprite
  }

  /** Deer face the way they last moved sideways; a hunted deer is removed (T-031d). */
  private drawAnimals(): void {
    const gone = new Set(this.animalImages.keys())
    for (const { id, pos } of listAnimals(this.view.world)) {
      gone.delete(id)
      const image = this.animalImage(id, pos)
      const x = centre(pos.x)
      // The short way round: a deer stepping across the seam does not turn about.
      const step = axisDelta(image.x, x, this.worldPixels.width, this.wrap)
      if (step !== 0) image.setFlipX(step < 0)
      image.setPosition(x, centre(pos.y))
    }
    for (const id of gone) {
      this.animalImages.get(id)!.destroy()
      this.animalImages.delete(id)
    }
  }

  private animalImage(id: string, pos: { x: number; y: number }): Phaser.GameObjects.Image {
    const existing = this.animalImages.get(id)
    if (existing) return existing
    const image = this.track(this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, COMPOSED.deer))
    this.animalImages.set(id, image.setDepth(DEPTH.animal))
    return image
  }

  /**
   * Pixel position, interpolated between the last two ticks. On a joined map it moves the short
   * way across the seam and is folded back onto the map.
   */
  private drawnPosition({ id, position }: Human): { x: number; y: number } {
    const from = this.view.previousPosition(id) ?? position
    const alpha = this.view.alpha()
    const { map } = this.view.world
    return this.fold(
      centre(interpolate(from.x, position.x, alpha, map.width, this.wrap)),
      centre(interpolate(from.y, position.y, alpha, map.height, this.wrap)),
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

  /** How many rest in each shelter, over its roof. Redrawn once per tick or for a new shelter. */
  private updateCounts(): void {
    const { world } = this.view
    if (world.tick === this.countTick && this.countLabels.size === this.drawnStructures.size) return
    this.countTick = world.tick
    const occupancy = shelterOccupancy(world)
    for (const { id, pos, size } of listStructures(world)) {
      const { inside, capacity } = occupancy[id]!
      const key = countTexture(this.textures, inside, capacity)
      this.countLabel(id, (pos.x + size / 2) * TILE_PIXELS, centre(pos.y)).setTexture(key)
    }
  }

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

  private resourceImage(id: string, pos: { x: number; y: number }): Phaser.GameObjects.Image {
    const existing = this.resourceImages.get(id)
    if (existing) return existing
    const image = this.track(this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, 0).setDepth(DEPTH.resource))
    this.resourceImages.set(id, image)
    return image
  }
}
