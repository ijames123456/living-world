import type * as Phaser from 'phaser'
import { wrapAxis } from '../../shared/utils/grid'
import { worldPixels } from './mapPixels'
import { TILE_PIXELS, type WorldView } from './worldView'
import { copyInView, copyOffsets } from './wrapView'

/** How far a sprite may reach past the copy that draws it, in pixels. */
const COPY_MARGIN = 2 * TILE_PIXELS

/** A camera that draws one copy of a joined map (D-075), `dx` and `dy` world lengths along. */
interface CopyCamera {
  readonly camera: Phaser.Cameras.Scene2D.Camera
  readonly dx: number
  readonly dy: number
}

/**
 * On a joined map (D-075) the main camera draws the terrain at the folded scroll and these
 * cameras draw the copies beside it: further terrain cameras first, then one camera per copy for
 * everything else, so that no copy's terrain covers a sprite of another. Empty otherwise.
 */
export class CopyCameras {
  private readonly scene: Phaser.Scene
  private readonly view: WorldView
  private readonly terrainCopies: CopyCamera[] = []
  private readonly objectCopies: CopyCamera[] = []
  /** Both lists together, joined once so that the per-frame alignment allocates nothing. */
  private copies: CopyCamera[] = []

  /**
   * Creates the set, still without cameras.
   *
   * @param scene - The scene whose cameras are used.
   * @param view - Gives the map.
   */
  constructor(scene: Phaser.Scene, view: WorldView) {
    this.scene = scene
    this.view = view
  }

  /**
   * On a joined map, adds the cameras that draw the copies beside the main one: enough to cover
   * the widest view the screen allows, so a resize never needs more. Cameras made here draw in
   * order after the main one: terrain copies, then the object copies.
   *
   * @param terrain - The terrain layer, which the object cameras leave out.
   */
  setUp(terrain: Phaser.GameObjects.GameObject): void {
    if (!this.view.world.map.wrap) return
    const world = worldPixels(this.view.world.map)
    const { width, height } = this.scene.scale
    const widest = Math.max(width, globalThis.screen?.width ?? 0)
    const tallest = Math.max(height, globalThis.screen?.height ?? 0)
    const offsets: { dx: number; dy: number }[] = []
    for (const dy of copyOffsets(tallest, world.height)) {
      for (const dx of copyOffsets(widest, world.width)) offsets.push({ dx, dy })
    }
    /**
     * Adds one camera over the whole canvas.
     *
     * @returns The new camera, the size of the screen.
     */
    const add = () => this.scene.cameras.add(0, 0, width, height)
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
  track<T extends Phaser.GameObjects.GameObject>(object: T): T {
    if (this.objectCopies.length === 0) return object
    this.scene.cameras.main.ignore(object)
    for (const { camera } of this.terrainCopies) camera.ignore(object)
    return object
  }

  /**
   * Folds the main camera's scroll back onto the map and lines every copy camera up beside it,
   * so the view scrolls on for ever and the seam never shows. A fold moves the scroll by a whole
   * world length, which draws exactly the same picture. A copy the view does not reach is hidden:
   * Phaser draws every sprite for every visible camera, seen or not.
   */
  align(): void {
    if (this.objectCopies.length === 0) return
    const main = this.scene.cameras.main
    const world = worldPixels(this.view.world.map)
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
}
