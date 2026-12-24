import type * as Phaser from 'phaser'
import { manhattan } from '../../shared/utils/grid'
import { creatureFrame } from '../art/creatureActions'
import { ANIMAL_SIZE, type AnimalKind } from '../art/pixels'
import { animalTexture } from '../art/textures'
import type { CopyCameras } from './CopyCameras'
import { followCreature, turnedLeft, type CreatureMotion } from './creatureMotion'
import { between, centre } from './mapPixels'
import { DEPTH, TILE_PIXELS, type WorldView } from './worldView'

interface CreatureSprite {
  readonly image: Phaser.GameObjects.Image
  motion: CreatureMotion
  /** As last seen: a wolf's rises when it bites. */
  satedUntil?: number
  seenTick: number
  bitAtMs?: number
}

interface Creature {
  readonly id: string
  readonly pos: { x: number; y: number }
  readonly satedUntil?: number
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
  draw(creatures: readonly Creature[]): void {
    const gone = new Set(this.sprites.keys())
    for (const creature of creatures) {
      gone.delete(creature.id)
      this.place(this.spriteOf(creature.id, creature.pos), creature)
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
   * @param creature - The animal as it is now.
   */
  private place(sprite: CreatureSprite, creature: Creature): void {
    const { map, tick } = this.view.world
    const { id, pos } = creature
    sprite.image.setFlipX(turnedLeft(sprite.motion.to, pos, sprite.image.flipX, map))
    this.watchForBite(sprite, creature)
    sprite.motion = followCreature(sprite.motion, pos, tick, map)
    const { from, to } = sprite.motion
    const moving = sprite.motion.tick === tick && (from.x !== to.x || from.y !== to.y)
    const alpha = moving ? this.view.alpha() : 1
    const { x, y } = between(from, to, alpha, this.view.world.map)
    const state = { id, moving, alpha, nowMs: this.scene.time.now, bitAtMs: sprite.bitAtMs }
    sprite.image.setPosition(x, y).setFrame(creatureFrame(this.kind, state))
  }

  /**
   * Starts a pounce when a wolf has bitten since it was last drawn, turned to the one it bit. A
   * human the bite killed is gone from the world, so the wolf then keeps its side.
   *
   * @param sprite - The sprite of that animal.
   * @param creature - The animal as it is now.
   */
  private watchForBite(sprite: CreatureSprite, { pos, satedUntil }: Creature): void {
    const { map, tick, humans } = this.view.world
    const bit = sprite.satedUntil !== undefined && satedUntil !== undefined && satedUntil > sprite.satedUntil
    const since = sprite.seenTick
    sprite.satedUntil = satedUntil
    sprite.seenTick = tick
    if (!bit) return
    sprite.bitAtMs = this.scene.time.now
    const bitten = Object.values(humans).find(
      (human) => (human.life?.lastAttackedTick ?? -1) > since && manhattan(map, pos, human.position) === 1,
    )
    if (bitten) sprite.image.setFlipX(turnedLeft(pos, bitten.position, sprite.image.flipX, map))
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
    const motion = followCreature(undefined, pos, tick, map)
    const sprite = { image: image.setDepth(DEPTH.animal), motion, seenTick: tick }
    this.sprites.set(id, sprite)
    return sprite
  }
}
