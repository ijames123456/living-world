import type * as Phaser from 'phaser'
import type { Human } from '../../simulation/engine/types'
import { isChild, isInside, listHumans } from '../../simulation/selectors'
import { animationFor, barFill, facedTile, frameAt, strideFrame, type AnimationDef } from '../art/animations'
import { isFlinching, moodOf } from '../art/humanMoods'
import { HUMAN_SIZE, lookOf, type Facing } from '../art/pixels'
import { facingOf } from '../art/sprites'
import { barTexture, humanFrame, humanTexture, iconTexture, poseFrame } from '../art/textures'
import type { CopyCameras } from './CopyCameras'
import { drawnPosition, fold, worldPixels } from './mapPixels'
import { DEPTH, TILE_PIXELS, type WorldView } from './worldView'
import { unwrapNear, wrappedDistance } from './wrapView'

/** How far above a human's middle its activity icon sits, and how far below its progress bar. */
const ICON_RISE = 0.75 * TILE_PIXELS
const BAR_DROP = 0.6 * TILE_PIXELS

interface HumanSprite {
  readonly image: Phaser.GameObjects.Image
  /** What it is doing, over its head. */
  readonly icon: Phaser.GameObjects.Image
  /** Building progress, under its feet. */
  readonly bar: Phaser.GameObjects.Image
  facing: Facing
  /** The last bite seen, by its tick, and when it was seen. */
  hurtTick: number | undefined
  hurtAtMs?: number
}

/** The sprites of every human, with their icons and bars. */
export class HumanSprites {
  private readonly sprites = new Map<string, HumanSprite>()
  private readonly scene: Phaser.Scene
  private readonly view: WorldView
  private readonly copies: CopyCameras

  /**
   * Creates the set, still without sprites.
   *
   * @param scene - The scene that draws them.
   * @param view - Gives the world, the selection and the progress of the tick.
   * @param copies - Tracks new sprites for the cameras of a joined map.
   */
  constructor(scene: Phaser.Scene, view: WorldView, copies: CopyCameras) {
    this.scene = scene
    this.view = view
    this.copies = copies
  }

  /**
   * Draws every human, drops the sprites of those gone, and keeps the selection ring and the camera on the selected human.
   *
   * @param ring - The selection ring.
   */
  draw(ring: Phaser.GameObjects.Graphics): void {
    const alpha = this.view.alpha()
    const gone = new Set(this.sprites.keys())
    let selected = false
    for (const human of listHumans(this.view.world)) {
      gone.delete(human.id)
      const hidden = isInside(this.view.world, human)
      const { x, y } = hidden ? this.shelterCentre(human) : drawnPosition(this.view, human)
      this.place(human, this.spriteOf(human), { x, y }, hidden, alpha)
      if (human.id !== this.view.selectedHumanId()) continue
      // A human inside a shelter has no ring; the camera stays with its shelter.
      selected = !hidden
      ring.setPosition(x, y)
      if (this.view.isFollowing()) this.scene.cameras.main.centerOn(x, y)
    }
    ring.setVisible(selected)
    for (const id of gone) {
      const { image, icon, bar } = this.sprites.get(id)!
      for (const object of [image, icon, bar]) object.destroy()
      this.sprites.delete(id)
    }
  }

  /**
   * Where a human was last drawn; one inside a shelter is at the shelter's middle.
   *
   * @param id - The human.
   * @returns The centre in world pixels, or undefined with no sprite.
   */
  drawnAt(id: string): { x: number; y: number } | undefined {
    const image = this.sprites.get(id)?.image
    return image && { x: image.x, y: image.y }
  }

  /**
   * Selects the human nearest to a world position, if one is within a tile. Says whether it did.
   *
   * @param worldX - The x position in world pixels.
   * @param worldY - The y position in world pixels.
   * @returns True when a human was selected.
   */
  selectNear(worldX: number, worldY: number): boolean {
    const { map } = this.view.world
    const point = fold(worldX, worldY, map)
    // Hit areas of neighbours overlap, so take the nearest human.
    /**
     * Measures how far a human is drawn from the clicked point.
     *
     * @param human - The human.
     * @returns The distance in pixels.
     */
    const offset = (human: Human) =>
      wrappedDistance(point, drawnPosition(this.view, human), worldPixels(map), map.wrap)
    // A human inside a shelter is not on the map to be clicked; the character bar selects it.
    const inView = listHumans(this.view.world).filter((human) => !isInside(this.view.world, human))
    inView.sort((a, b) => offset(a) - offset(b))
    const nearest = inView[0]
    if (!nearest || offset(nearest) > TILE_PIXELS) return false
    this.view.selectHuman(nearest.id)
    return true
  }

  /**
   * The middle of the shelter a hidden human rests in.
   *
   * @param human - A human inside a shelter.
   * @returns The centre of the shelter, in world pixels.
   */
  private shelterCentre(human: Human): { x: number; y: number } {
    const { pos, size } = this.view.world.structures[human.activity.targetId!]!
    return { x: (pos.x + size / 2) * TILE_PIXELS, y: (pos.y + size / 2) * TILE_PIXELS }
  }

  /**
   * Places one human sprite and sets its facing, frame, animation icon and progress bar.
   *
   * @param human - The human.
   * @param sprite - The sprite of that human.
   * @param position - The centre to draw at, in world pixels.
   * @param hidden - Whether the human is inside a shelter.
   * @param alpha - How far between the last and the current tick the picture is, from 0 to 1.
   */
  private place(
    human: Human,
    sprite: HumanSprite,
    { x, y }: { x: number; y: number },
    hidden: boolean,
    alpha: number,
  ): void {
    const from = this.view.previousPosition(human.id) ?? human.position
    const moving = from.x !== human.position.x || from.y !== human.position.y
    this.watchForBite(human, sprite)
    const flinching = isFlinching(this.scene.time.now, sprite.hurtAtMs)
    const animation = hidden || flinching ? null : animationFor(this.view.world, human, moving)
    sprite.facing = this.facing(human, sprite.facing, from, animation)
    sprite.image.setVisible(!hidden).setPosition(x, y)
    sprite.icon.setVisible(animation !== null)
    sprite.bar.setVisible(animation?.progress === true)
    if (!animation) {
      sprite.image.setFrame(this.unbusyFrame(human, sprite, moving, alpha))
      return
    }
    const { pose, icon, iconAt: [dx, dy] = [0, -ICON_RISE] } = frameAt(animation, this.scene.time.now)
    sprite.image.setFrame(pose === 'stand' ? humanFrame(sprite.facing, 0) : poseFrame(sprite.facing, pose))
    sprite.icon.setTexture(iconTexture(this.scene.textures, icon)).setPosition(x + dx, y + dy)
    if (!animation.progress) return
    const filled = barFill(human.activity.workTicks, this.view.world.config.actions.buildWorkTicks)
    sprite.bar.setTexture(barTexture(this.scene.textures, filled)).setPosition(x, y + BAR_DROP)
  }

  /**
   * Starts a flinch when a human has been bitten since it was last drawn.
   *
   * @param human - The human.
   * @param sprite - The sprite of that human.
   */
  private watchForBite(human: Human, sprite: HumanSprite): void {
    const bitten = human.life?.lastAttackedTick
    if (bitten === sprite.hurtTick) return
    sprite.hurtTick = bitten
    sprite.hurtAtMs = this.scene.time.now
  }

  /**
   * The frame of a human with no activity to show: its mood, or the stride while it walks. A flinch
   * wins over walking.
   *
   * @param human - The human.
   * @param sprite - The sprite of that human.
   * @param moving - Whether it moves in this tick.
   * @param alpha - How far between the last and the current tick the picture is, from 0 to 1.
   * @returns The frame of its sheet.
   */
  private unbusyFrame(human: Human, sprite: HumanSprite, moving: boolean, alpha: number): number {
    const nowMs = this.scene.time.now
    const { hurtAtMs, facing } = sprite
    if (moving && !isFlinching(nowMs, hurtAtMs)) return humanFrame(facing, strideFrame(true, alpha))
    const weary = human.status.critical.length > 0
    const { pose, turn = facing } = moodOf({ id: human.id, nowMs, hurtAtMs, weary })
    return pose === 'stand' ? humanFrame(turn, 0) : poseFrame(turn, pose)
  }

  /**
   * The way it last walked, or towards what it works on.
   *
   * @param human - The human.
   * @param previous - The facing so far.
   * @param from - The position in the previous tick.
   * @param animation - The animation playing, or null.
   * @returns The facing to draw.
   */
  private facing(human: Human, previous: Facing, from: Human['position'], animation: AnimationDef | null): Facing {
    const faced = animation && facedTile(this.view.world, human, animation.face)
    const start = faced ? human.position : from
    const { map } = this.view.world
    // A step, or a look, across the seam of a joined map goes the short way, not across the map.
    const to = unwrapNear(start, faced ?? human.position, map, map.wrap)
    return facingOf(start, to, previous)
  }

  /**
   * Gets the sprite of a human, making it on first use and changing its sheet when the human grows up.
   *
   * @param human - The human.
   * @returns The sprite.
   */
  private spriteOf(human: Human): HumanSprite {
    const { id, life } = human
    const { textures } = this.scene
    const sex = life?.sex
    const key = humanTexture(textures, { ...lookOf(id, sex), sex, child: isChild(this.view.world, human) })
    const existing = this.sprites.get(id)
    if (existing) {
      // A child grows up in place: the sheet changes, the frame is set again by `place`.
      if (existing.image.texture.key !== key) existing.image.setTexture(key)
      return existing
    }
    // The sheet has twice the pixels of a tile, so it is drawn at half size.
    const image = this.copies.track(this.scene.add.image(0, 0, key, 0).setDepth(DEPTH.human).setScale(TILE_PIXELS / HUMAN_SIZE))
    /**
     * Makes a hidden label-depth image, used for the icon and the bar.
     *
     * @returns The new hidden image.
     */
    const overlay = () =>
      this.copies.track(this.scene.add.image(0, 0, barTexture(textures, 0)).setDepth(DEPTH.label).setVisible(false))
    const hurtTick = life?.lastAttackedTick
    const sprite: HumanSprite = { image, icon: overlay(), bar: overlay(), facing: 'down', hurtTick }
    this.sprites.set(id, sprite)
    return sprite
  }
}
