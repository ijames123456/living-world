import type * as Phaser from 'phaser'
import { walkStep } from '../art/animations'
import { ATLAS_KEY } from '../art/textures'
import type { CopyCameras } from './CopyCameras'
import { followCreature, turnedLeft, type CreatureMotion } from './creatureMotion'
import { between, centre } from './mapPixels'
import { DEPTH, type WorldView } from './worldView'

interface CreatureSprite {
  readonly image: Phaser.GameObjects.Image
  motion: CreatureMotion
}

/** The sprites of one kind of animal, deer or wolves. */
export class CreatureSprites {
  private readonly sprites = new Map<string, CreatureSprite>()
  private readonly scene: Phaser.Scene
  private readonly view: WorldView
  private readonly copies: CopyCameras
  private readonly frames: readonly number[]

  /**
   * Creates the set, still without sprites.
   *
   * @param scene - The scene that draws them.
   * @param view - Gives the world and the progress of the tick.
   * @param copies - Tracks new sprites for the cameras of a joined map.
   * @param frames - The atlas frames: standing, then the two steps.
   */
  constructor(scene: Phaser.Scene, view: WorldView, copies: CopyCameras, frames: readonly number[]) {
    this.scene = scene
    this.view = view
    this.copies = copies
    this.frames = frames
  }

  /**
   * Draws deer or wolves: each slides from tile to tile, steps on the way and faces the way it
   * last moved sideways. One no longer in the world, such as a hunted deer (T-031d), is removed.
   *
   * @param creatures - The creatures now in the world.
   */
  draw(creatures: readonly { id: string; pos: { x: number; y: number } }[]): void {
    const gone = new Set(this.sprites.keys())
    for (const { id, pos } of creatures) {
      gone.delete(id)
      this.place(this.spriteOf(id, pos), pos)
    }
    for (const id of gone) {
      this.sprites.get(id)!.image.destroy()
      this.sprites.delete(id)
    }
  }

  /**
   * Places one animal and sets its frame and the side it faces.
   *
   * @param sprite - The sprite of that animal.
   * @param pos - The tile it is on.
   */
  private place(sprite: CreatureSprite, pos: { x: number; y: number }): void {
    const { map, tick } = this.view.world
    sprite.image.setFlipX(turnedLeft(sprite.motion.to, pos, sprite.image.flipX, map))
    sprite.motion = followCreature(sprite.motion, pos, tick, map)
    const { from, to } = sprite.motion
    const moving = sprite.motion.tick === tick && (from.x !== to.x || from.y !== to.y)
    const alpha = moving ? this.view.alpha() : 1
    const { x, y } = between(from, to, alpha, this.view.world.map)
    sprite.image.setPosition(x, y).setFrame(this.frames[walkStep(moving, alpha, to)]!)
  }

  /**
   * Gets the sprite of an animal, making it on first use.
   *
   * @param id - The creature id.
   * @param pos - The tile position.
   * @returns The sprite.
   */
  private spriteOf(id: string, pos: { x: number; y: number }): CreatureSprite {
    const existing = this.sprites.get(id)
    if (existing) return existing
    const image = this.copies.track(this.scene.add.image(centre(pos.x), centre(pos.y), ATLAS_KEY, this.frames[0]!))
    const { map, tick } = this.view.world
    const sprite = { image: image.setDepth(DEPTH.animal), motion: followCreature(undefined, pos, tick, map) }
    this.sprites.set(id, sprite)
    return sprite
  }
}
