import * as Phaser from 'phaser'
import type { Tile, WorldState } from '../../simulation/engine/types'
import { getTile, listResources, listStructures } from '../../simulation/selectors'

/** Placeholder art (D-012). */
const TILE_COLOURS: Record<Tile, number> = {
  grass: 0x5a9e4b,
  tree: 0x23502a,
  rock: 0x8a8a8a,
  water: 0x3b7dd8,
}

export const TILE_PIXELS = 10

export class WorldScene extends Phaser.Scene {
  private readonly world: WorldState

  constructor(world: WorldState) {
    super('world')
    this.world = world
  }

  create(): void {
    const { map } = this.world
    const graphics = this.add.graphics()
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        graphics.fillStyle(TILE_COLOURS[getTile(map, x, y)])
        graphics.fillRect(x * TILE_PIXELS, y * TILE_PIXELS, TILE_PIXELS, TILE_PIXELS)
      }
    }
    for (const structure of listStructures(this.world)) {
      const size = structure.size * TILE_PIXELS
      graphics.fillStyle(0x8b5a2b)
      graphics.fillRect(structure.pos.x * TILE_PIXELS, structure.pos.y * TILE_PIXELS, size, size)
    }
    for (const resource of listResources(this.world)) {
      if (resource.kind !== 'food') continue
      graphics.fillStyle(0xd9365e)
      graphics.fillCircle(
        (resource.pos.x + 0.5) * TILE_PIXELS,
        (resource.pos.y + 0.5) * TILE_PIXELS,
        TILE_PIXELS * 0.4,
      )
    }
  }
}
