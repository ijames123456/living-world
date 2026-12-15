import * as Phaser from 'phaser'
import type { Human, Tile, WorldState } from '../../simulation/engine/types'
import { getTile, listAnimals, listHumans, listResources, listStructures } from '../../simulation/selectors'
import { DragTracker } from './DragTracker'

/** Placeholder art (D-012). */
const TILE_COLOURS: Record<Tile, number> = {
  grass: 0x5a9e4b,
  tree: 0x23502a,
  rock: 0x8a8a8a,
  water: 0x3b7dd8,
}

export const TILE_PIXELS = 10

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

/** Shelter colour (placeholder art). */
const SHELTER_COLOUR = 0x8b5a2b

/** Deer colour (placeholder art). */
const DEER_COLOUR = 0xffd23f
/** Half the width of a deer's diamond: larger than a tile, so deer stand out on the map. */
const DEER_RADIUS = TILE_PIXELS * 0.7

export class WorldScene extends Phaser.Scene {
  private readonly view: WorldView
  private structureLayer!: Phaser.GameObjects.Graphics
  /** Structures drawn last time; the layer is redrawn only when this changes. */
  private drawnStructures = -1
  private foodLayer!: Phaser.GameObjects.Graphics
  private animalLayer!: Phaser.GameObjects.Graphics
  private humanLayer!: Phaser.GameObjects.Graphics
  private readonly drag = new DragTracker()

  constructor(view: WorldView) {
    super('world')
    this.view = view
  }

  create(): void {
    this.drawTerrain()
    this.structureLayer = this.add.graphics()
    this.foodLayer = this.add.graphics()
    this.animalLayer = this.add.graphics()
    this.humanLayer = this.add.graphics()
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
      if (this.drag.end()) this.selectNear(pointer.worldX, pointer.worldY)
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

  /** Selects the human nearest to a world position, if one is within a tile. */
  private selectNear(worldX: number, worldY: number): void {
    // Hit areas of neighbours overlap, so take the nearest human.
    const offset = (human: Human) => {
      const { x, y } = this.drawnPosition(human)
      return Math.hypot(worldX - x, worldY - y)
    }
    const nearest = listHumans(this.view.world).sort((a, b) => offset(a) - offset(b))[0]
    if (nearest && offset(nearest) <= TILE_PIXELS) this.view.selectHuman(nearest.id)
  }

  update(): void {
    this.drawStructures()
    this.drawFood()
    this.drawAnimals()
    this.humanLayer.clear()
    for (const human of listHumans(this.view.world)) {
      const { x, y } = this.drawnPosition(human)
      if (this.view.isFollowing() && human.id === this.view.selectedHumanId()) {
        this.cameras.main.centerOn(x, y)
      }
      this.humanLayer.fillStyle(human.identity.appearance.colour)
      this.humanLayer.fillCircle(x, y, TILE_PIXELS * 0.5)
      this.humanLayer.lineStyle(1, 0x000000)
      this.humanLayer.strokeCircle(x, y, TILE_PIXELS * 0.5)
      if (human.id === this.view.selectedHumanId()) {
        this.humanLayer.lineStyle(2, 0xffffff)
        this.humanLayer.strokeCircle(x, y, TILE_PIXELS)
      }
    }
  }

  /** Deer are diamonds, so they are not mistaken for humans, bushes, trees or shelters. */
  private drawAnimals(): void {
    this.animalLayer.clear()
    this.animalLayer.fillStyle(DEER_COLOUR)
    this.animalLayer.lineStyle(2, 0x000000)
    for (const { pos } of listAnimals(this.view.world)) {
      const x = centre(pos.x)
      const y = centre(pos.y)
      const corners = [
        new Phaser.Math.Vector2(x, y - DEER_RADIUS),
        new Phaser.Math.Vector2(x + DEER_RADIUS, y),
        new Phaser.Math.Vector2(x, y + DEER_RADIUS),
        new Phaser.Math.Vector2(x - DEER_RADIUS, y),
      ]
      this.animalLayer.fillPoints(corners, true)
      this.animalLayer.strokePoints(corners, true)
    }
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
   * Terrain never changes, so it is drawn once into a texture with one pixel per
   * tile and scaled up. A graphics object with every tile would be redrawn each
   * frame, which is too slow on a large map. Structures have their own layer.
   */
  private drawTerrain(): void {
    const { map } = this.view.world
    const texture = this.textures.createCanvas('terrain', map.width, map.height)!
    const context = texture.getContext()
    const fill = (colour: number, x: number, y: number, size: number) => {
      context.fillStyle = `#${colour.toString(16).padStart(6, '0')}`
      context.fillRect(x, y, size, size)
    }
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) fill(TILE_COLOURS[getTile(map, x, y)], x, y, 1)
    }
    texture.refresh()
    this.add.image(0, 0, 'terrain').setOrigin(0, 0).setScale(TILE_PIXELS)
  }

  /**
   * Humans build shelters (T-030b), so structures have their own layer. Structures are only
   * added, never moved or removed, so it is redrawn only when their number changes.
   */
  private drawStructures(): void {
    const structures = listStructures(this.view.world)
    if (structures.length === this.drawnStructures) return
    this.drawnStructures = structures.length
    this.structureLayer.clear()
    this.structureLayer.fillStyle(SHELTER_COLOUR)
    for (const { pos, size } of structures) {
      this.structureLayer.fillRect(pos.x * TILE_PIXELS, pos.y * TILE_PIXELS, size * TILE_PIXELS, size * TILE_PIXELS)
    }
  }

  /**
   * Bushes and wood trees change, so they have their own layer. An empty one is dimmed.
   * A tree is a forest-coloured circle with a trunk-brown ring (T-030a).
   */
  private drawFood(): void {
    this.foodLayer.clear()
    for (const resource of listResources(this.view.world)) {
      if (resource.kind === 'water') continue
      const alpha = resource.amount > 0 ? 1 : 0.25
      const x = centre(resource.pos.x)
      const y = centre(resource.pos.y)
      if (resource.kind === 'food') {
        this.foodLayer.fillStyle(0xd9365e, alpha)
        this.foodLayer.fillCircle(x, y, TILE_PIXELS * 0.4)
        continue
      }
      this.foodLayer.fillStyle(TILE_COLOURS.tree, alpha)
      this.foodLayer.fillCircle(x, y, TILE_PIXELS * 0.45)
      this.foodLayer.lineStyle(2, 0x8b5a2b, alpha)
      this.foodLayer.strokeCircle(x, y, TILE_PIXELS * 0.45)
    }
  }
}
