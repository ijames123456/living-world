import * as Phaser from 'phaser'
import type { Human, Tile, WorldState } from '../../simulation/engine/types'
import { getTile, listHumans, listResources, listStructures } from '../../simulation/selectors'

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
  previousPosition(id: string): { x: number; y: number } | undefined
  /** Progress towards the next tick, 0..1. */
  alpha(): number
}

const centre = (tile: number) => (tile + 0.5) * TILE_PIXELS

export class WorldScene extends Phaser.Scene {
  private readonly view: WorldView
  private foodLayer!: Phaser.GameObjects.Graphics
  private humanLayer!: Phaser.GameObjects.Graphics

  constructor(view: WorldView) {
    super('world')
    this.view = view
  }

  create(): void {
    this.drawTerrain()
    this.foodLayer = this.add.graphics()
    this.humanLayer = this.add.graphics()
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      // Hit areas of neighbours overlap, so take the nearest human.
      const offset = (human: Human) => {
        const { x, y } = this.drawnPosition(human)
        return Math.hypot(pointer.x - x, pointer.y - y)
      }
      const nearest = listHumans(this.view.world).sort((a, b) => offset(a) - offset(b))[0]
      if (nearest && offset(nearest) <= TILE_PIXELS) this.view.selectHuman(nearest.id)
    })
  }

  update(): void {
    this.drawFood()
    this.humanLayer.clear()
    for (const human of listHumans(this.view.world)) {
      const { x, y } = this.drawnPosition(human)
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

  /** Pixel position, interpolated between the last two ticks. */
  private drawnPosition({ id, position }: Human): { x: number; y: number } {
    const from = this.view.previousPosition(id) ?? position
    const alpha = this.view.alpha()
    return {
      x: centre(from.x + (position.x - from.x) * alpha),
      y: centre(from.y + (position.y - from.y) * alpha),
    }
  }

  private drawTerrain(): void {
    const { map } = this.view.world
    const graphics = this.add.graphics()
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        graphics.fillStyle(TILE_COLOURS[getTile(map, x, y)])
        graphics.fillRect(x * TILE_PIXELS, y * TILE_PIXELS, TILE_PIXELS, TILE_PIXELS)
      }
    }
    for (const structure of listStructures(this.view.world)) {
      const size = structure.size * TILE_PIXELS
      graphics.fillStyle(0x8b5a2b)
      graphics.fillRect(structure.pos.x * TILE_PIXELS, structure.pos.y * TILE_PIXELS, size, size)
    }
  }

  /** Bushes change, so they have their own layer. An empty bush is dimmed. */
  private drawFood(): void {
    this.foodLayer.clear()
    for (const resource of listResources(this.view.world)) {
      if (resource.kind !== 'food') continue
      this.foodLayer.fillStyle(0xd9365e, resource.amount > 0 ? 1 : 0.25)
      this.foodLayer.fillCircle(centre(resource.pos.x), centre(resource.pos.y), TILE_PIXELS * 0.4)
    }
  }
}
