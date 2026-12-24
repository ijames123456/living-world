import type * as Phaser from 'phaser'
import { TERRAIN_SIZE } from '../art/pixels'
import { changedTreeTiles } from '../art/sprites'
import { TERRAIN_KEY, buildTerrainTexture } from '../art/textures'
import { TerrainSheet, terrainLook } from '../art/terrainTiles'
import { TILE_PIXELS, type WorldView } from './worldView'

/**
 * The ground: one tilemap layer built once; only visible tiles are drawn. The only change is a
 * felled tree turning into grass (D-073), which `update` redraws. The one layer is drawn by every
 * terrain camera, so a redraw shows in every copy of a joined map.
 */
export class TerrainLayer {
  private readonly view: WorldView
  /** Tile indices drawn as trees. */
  private readonly trees = new Set<number>()
  /** The frame of each felled tree's grass, drawn ahead so that it is already on the sheet. */
  private readonly felled = new Map<number, number>()
  private readonly map: Phaser.Tilemaps.Tilemap
  private tick = -1
  readonly layer: Phaser.GameObjects.GameObject

  /**
   * Draws the sheet and the layer.
   *
   * @param scene - The scene that draws them.
   * @param view - Gives the world.
   */
  constructor(scene: Phaser.Scene, view: WorldView) {
    this.view = view
    const sheet = new TerrainSheet()
    const data = this.frames(sheet)
    buildTerrainTexture(scene.textures, sheet.pictures())
    this.map = scene.make.tilemap({ data, tileWidth: TERRAIN_SIZE, tileHeight: TERRAIN_SIZE })
    const tileset = this.map.addTilesetImage(TERRAIN_KEY, TERRAIN_KEY, TERRAIN_SIZE, TERRAIN_SIZE)!
    this.layer = this.map.createLayer(0, tileset, 0, 0)!.setScale(TILE_PIXELS / TERRAIN_SIZE)
  }

  /**
   * Finds the frame of every tile, and of the grass each tree will leave.
   *
   * @param sheet - The sheet that collects the pictures.
   * @returns The frames, row by row.
   */
  private frames(sheet: TerrainSheet): number[][] {
    const { map } = this.view.world
    return Array.from({ length: map.height }, (_, y) =>
      Array.from({ length: map.width }, (_, x) => {
        const look = terrainLook(map, x, y)
        if (look.standing === 'tree') {
          const index = y * map.width + x
          this.trees.add(index)
          this.felled.set(index, sheet.frameOf({ ...look, standing: 'none' }))
        }
        return sheet.frameOf(look)
      }),
    )
  }

  /** Redraws trees felled since the last tick drawn. Checked once per tick, not per frame. */
  update(): void {
    const { map, tick } = this.view.world
    if (tick === this.tick) return
    this.tick = tick
    for (const index of changedTreeTiles(this.trees, map.tiles)) {
      const x = index % map.width
      this.map.putTileAt(this.felled.get(index)!, x, (index - x) / map.width)
    }
  }
}
