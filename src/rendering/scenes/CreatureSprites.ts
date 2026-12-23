import type * as Phaser from 'phaser'
import { strideFrame } from '../art/animations'
import { ANIMAL_SIZE, type AnimalKind } from '../art/pixels'
import { animalTexture } from '../art/textures'
import type { CopyCameras } from './CopyCameras'
import { followCreature, turnedLeft, type CreatureMotion } from './creatureMotion'
import { between, centre } from './mapPixels'
import { DEPTH, TILE_PIXELS, type WorldView } from './worldView'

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
  private readonly kind: AnimalKind

  /**
   * Creates the set, still without sprites.
   *
   * @param scene - The scene that draws them.
   * @param view - Gives the world and the progress of the tick.
   * @param copies - Tracks new sprites for the cameras of a joined map.
   * @param kind - Which animal they show.
   */
  constructor(scene: Phaser.Scene, view: WorldView, copies: CopyCameras, kind: AnimalKind) {
    this.scene = scene
    this.view = view
    this.copies = copies
    this.kind = kind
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
    sprite.image.setPosition(x, y).setFrame(strideFrame(moving, alpha))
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
    const key = animalTexture(this.scene.textures, this.kind)
    const image = this.copies.track(
      this.scene.add.image(centre(pos.x), centre(pos.y), key, 0).setScale(TILE_PIXELS / ANIMAL_SIZE),
    )
    const { map, tick } = this.view.world
    const sprite = { image: image.setDepth(DEPTH.animal), motion: followCreature(undefined, pos, tick, map) }
    this.sprites.set(id, sprite)
    return sprite
  }
}
