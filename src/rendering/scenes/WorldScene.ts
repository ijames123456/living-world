import * as Phaser from 'phaser'
import type { Human, WorldState } from '../../simulation/engine/types'
import { getTile, listAnimals, listHumans, listResources, listStructures } from '../../simulation/selectors'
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
import { ATLAS_KEY, SHEET_KEY, buildAtlas, humanFrame, humanTexture } from '../art/textures'
import { DragTracker } from './DragTracker'
import { tileAt } from './tileAt'

export const TILE_PIXELS = ART_SIZE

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
  /** `select` picks humans and bushes; any other tool acts on tiles (V2.1, D-074). */
  toolMode(): string
  /** Whether the current tool can act on the tile under the pointer; null when off the map. */
  checkTile(tile: { x: number; y: number } | null): boolean
  pickTile(tile: { x: number; y: number }): void
}

const centre = (tile: number) => (tile + 0.5) * TILE_PIXELS

/** Outline of the tile a tool would act on: allowed, refused. */
const HIGHLIGHT = { ok: 0xffffff, refused: 0xf43f5e }

/** Drawing order: terrain is 0. */
const DEPTH = { structure: 1, resource: 2, animal: 3, selection: 4, human: 5 }

interface HumanSprite {
  readonly image: Phaser.GameObjects.Image
  facing: Facing
}

export class WorldScene extends Phaser.Scene {
  private readonly view: WorldView
  private readonly drawnStructures = new Set<string>()
  private readonly resourceImages = new Map<string, Phaser.GameObjects.Image>()
  private readonly humanSprites = new Map<string, HumanSprite>()
  private readonly animalImages = new Map<string, Phaser.GameObjects.Image>()
  /** Tile indices drawn as trees; a felled one is redrawn as grass (D-073). */
  private readonly treeTiles = new Set<number>()
  private terrainMap!: Phaser.Tilemaps.Tilemap
  private terrainTick = -1
  private selectionRing!: Phaser.GameObjects.Graphics
  private tileHighlight!: Phaser.GameObjects.Rectangle
  /** False once the pointer leaves the canvas, e.g. onto a panel. */
  private hovering = false
  private readonly drag = new DragTracker()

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
    this.selectionRing = this.add.graphics().setDepth(DEPTH.selection)
    this.selectionRing.lineStyle(2, 0xffffff)
    this.selectionRing.strokeCircle(0, 0, TILE_PIXELS * 0.7)
    this.tileHighlight = this.add
      .rectangle(0, 0, TILE_PIXELS, TILE_PIXELS)
      .setDepth(DEPTH.selection)
      .setVisible(false)
    this.setUpCamera()
    this.input.on('gameout', () => (this.hovering = false))
    this.input.on('pointerdown', () => (this.hovering = true))
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.drag.start(pointer.x, pointer.y))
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
      if (this.drag.end()) this.click(pointer.worldX, pointer.worldY)
    })
    this.input.on('pointerupoutside', () => this.drag.end())
  }

  /** The view shows part of the map, stays inside it, and starts on the first human. */
  private setUpCamera(): void {
    const { map } = this.view.world
    const camera = this.cameras.main
    camera.setBounds(0, 0, map.width * TILE_PIXELS, map.height * TILE_PIXELS)
    // Not the mean of all positions: with humans spread over the map that point can show nobody.
    const first = listHumans(this.view.world)[0]
    if (first) camera.centerOn(centre(first.position.x), centre(first.position.y))
  }

  /** With the select tool a human wins over the tile under it; other tools act on the tile. */
  private click(worldX: number, worldY: number): void {
    if (this.view.toolMode() === 'select' && this.selectNear(worldX, worldY)) return
    const tile = tileAt(worldX, worldY, this.view.world.map, TILE_PIXELS)
    if (tile) this.view.pickTile(tile)
  }

  /** Selects the human nearest to a world position, if one is within a tile. Says whether it did. */
  private selectNear(worldX: number, worldY: number): boolean {
    // Hit areas of neighbours overlap, so take the nearest human.
    const offset = (human: Human) => {
      const { x, y } = this.drawnPosition(human)
      return Math.hypot(worldX - x, worldY - y)
    }
    const nearest = listHumans(this.view.world).sort((a, b) => offset(a) - offset(b))[0]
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

  private hoveredTile(): { x: number; y: number } | null {
    if (!this.hovering || this.view.toolMode() === 'select') return null
    const { x, y } = this.input.activePointer
    const point = this.cameras.main.getWorldPoint(x, y)
    return tileAt(point.x, point.y, this.view.world.map, TILE_PIXELS)
  }

  update(): void {
    this.updateTerrain()
    this.drawStructures()
    this.drawResources()
    this.drawAnimals()
    this.drawHumans()
    this.drawTileHighlight()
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
      sprite.facing = facingOf(from, human.position, sprite.facing)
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
    const image = this.add.image(0, 0, key, 0).setDepth(DEPTH.human)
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
      if (x !== image.x) image.setFlipX(x < image.x)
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
    const image = this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, COMPOSED.deer)
    this.animalImages.set(id, image.setDepth(DEPTH.animal))
    return image
  }

  /** Pixel position, interpolated between the last two ticks. */
  private drawnPosition({ id, position }: Human): { x: number; y: number } {
    const from = this.view.previousPosition(id) ?? position
    const alpha = this.view.alpha()
    return {
      x: centre(from.x + (position.x - from.x) * alpha),
      y: centre(from.y + (position.y - from.y) * alpha),
    }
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
    tilemap.createLayer(0, tileset, 0, 0)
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
          this.add.image(x, y, ATLAS_KEY, shelterTile(dx, dy, size)).setDepth(DEPTH.structure)
        }
      }
    }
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
    const image = this.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, 0).setDepth(DEPTH.resource)
    this.resourceImages.set(id, image)
    return image
  }
}
