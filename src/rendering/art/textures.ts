/** Builds the textures the scene draws from: the tile atlas and one walk sheet per shirt colour. */
import type * as Phaser from 'phaser'
import {
  ART_SIZE,
  BERRIES,
  DEER,
  DEER_STEPS,
  FACINGS,
  ICONS,
  PALETTE,
  POSES,
  ROCK,
  WALK_FRAMES,
  WATER,
  WOLF,
  WOLF_STEPS,
  barGrid,
  countGrid,
  humanGrid,
  poseGrid,
  type Facing,
  type IconName,
  type PixelGrid,
  type Pose,
} from './pixels'
import type { Sex } from '../../simulation/engine/types'
import { COMPOSED, RECIPES, SHEET_COLUMNS, SHEET_TILES } from './sprites'

export const SHEET_KEY = 'tiny-town'
export const ATLAS_KEY = 'tiles'

const GRIDS = {
  water: WATER,
  rock: ROCK,
  berries: BERRIES,
  deer: DEER,
  wolf: WOLF,
  deerStepA: DEER_STEPS[0]!,
  deerStepB: DEER_STEPS[1]!,
  wolfStepA: WOLF_STEPS[0]!,
  wolfStepB: WOLF_STEPS[1]!,
}

/**
 * Draws a pixel grid on a canvas, one pixel per grid cell.
 *
 * @param context - The canvas context to draw on.
 * @param grid - The pixel grid.
 * @param left - The left edge on the canvas, in pixels.
 * @param top - The top edge on the canvas, in pixels.
 * @param shirt - A colour that replaces the shirt pixels.
 */
function paint(
  context: CanvasRenderingContext2D,
  grid: PixelGrid,
  left: number,
  top: number,
  shirt?: string,
): void {
  grid.forEach((row, y) => {
    let x = 0
    for (const key of row) {
      const colour = key === 'c' ? shirt : PALETTE[key]
      if (colour) {
        context.fillStyle = colour
        context.fillRect(left + x, top + y, 1, 1)
      }
      x++
    }
  })
}

/**
 * Finds the left edge of a tile on the sheet.
 *
 * @param index - The tile index.
 * @returns The x position in pixels.
 */
const column = (index: number) => (index % SHEET_COLUMNS) * ART_SIZE
/**
 * Finds the top edge of a tile on the sheet.
 *
 * @param index - The tile index.
 * @returns The y position in pixels.
 */
const row = (index: number) => Math.floor(index / SHEET_COLUMNS) * ART_SIZE

/**
 * The pack's sheet with the composed tiles appended; frame n is tile n.
 *
 * @param textures - The Phaser texture manager; the pack sheet must be loaded.
 */
export function buildAtlas(textures: Phaser.Textures.TextureManager): void {
  const sheet = textures.get(SHEET_KEY).getSourceImage() as HTMLImageElement
  const names = Object.keys(RECIPES) as (keyof typeof RECIPES)[]
  const count = SHEET_TILES + names.length
  const height = Math.ceil(count / SHEET_COLUMNS) * ART_SIZE
  const atlas = textures.createCanvas(ATLAS_KEY, SHEET_COLUMNS * ART_SIZE, height)!
  const context = atlas.getContext()
  context.drawImage(sheet, 0, 0)

  /**
   * Copies one pack tile onto the atlas.
   *
   * @param tile - The tile index to copy from the pack sheet.
   * @param at - The tile index to draw it at in the atlas.
   */
  const stamp = (tile: number, at: number) =>
    context.drawImage(
      sheet,
      column(tile), row(tile), ART_SIZE, ART_SIZE,
      column(at), row(at), ART_SIZE, ART_SIZE,
    )
  for (const name of names) {
    const { base, over } = RECIPES[name]
    const at = COMPOSED[name]
    if (base !== null) stamp(base, at)
    if (typeof over === 'number') stamp(over, at)
    else paint(context, GRIDS[over], column(at), row(at))
  }
  for (let i = 0; i < count; i++) atlas.add(i, 0, column(i), row(i), ART_SIZE, ART_SIZE)
  atlas.refresh()
}

/**
 * Finds the walk frame of a human on its sheet.
 *
 * @param facing - The way the human faces.
 * @param step - The walk frame.
 * @returns The frame index.
 */
export const humanFrame = (facing: Facing, step: number) =>
  FACINGS.indexOf(facing) * WALK_FRAMES + step

/**
 * Pose frames follow the walk frames on the sheet.
 *
 * @param facing - The way the human faces.
 * @param pose - The pose.
 * @returns The frame index.
 */
export const poseFrame = (facing: Facing, pose: Pose) =>
  FACINGS.length * WALK_FRAMES + FACINGS.indexOf(facing) * POSES.length + POSES.indexOf(pose)

/**
 * Texture key of a human's walk sheet, drawn on first use.
 *
 * @param textures - The Phaser texture manager.
 * @param colour - The shirt colour as an RGB number.
 * @param sex - The sex, which picks body, hair and dress.
 * @param child - Whether to draw a child.
 * @returns The texture key.
 */
export function humanTexture(textures: Phaser.Textures.TextureManager, colour: number, sex?: Sex, child = false): string {
  const key = `human-${colour}${sex === 'female' ? '-female' : ''}${child ? '-child' : ''}`
  if (textures.exists(key)) return key
  const frames = FACINGS.length * (WALK_FRAMES + POSES.length)
  const sheet = textures.createCanvas(key, frames * ART_SIZE, ART_SIZE)!
  const context = sheet.getContext()
  const shirt = `#${colour.toString(16).padStart(6, '0')}`
  /**
   * Paints one grid into a frame of the sheet and registers the frame.
   *
   * @param frame - The frame index on the sheet.
   * @param grid - The pixel grid.
   */
  const draw = (frame: number, grid: PixelGrid) => {
    paint(context, grid, frame * ART_SIZE, 0, shirt)
    sheet.add(frame, 0, frame * ART_SIZE, 0, ART_SIZE, ART_SIZE)
  }
  for (const facing of FACINGS) {
    for (let step = 0; step < WALK_FRAMES; step++) draw(humanFrame(facing, step), humanGrid(facing, step, sex, child))
    for (const pose of POSES) draw(poseFrame(facing, pose), poseGrid(facing, pose, sex, child))
  }
  sheet.refresh()
  return key
}

/**
 * Texture key of a shelter's `inside/capacity` label, drawn on first use.
 *
 * @param textures - The Phaser texture manager.
 * @param inside - How many are in the shelter.
 * @param capacity - How many it holds.
 * @returns The texture key.
 */
export function countTexture(textures: Phaser.Textures.TextureManager, inside: number, capacity: number): string {
  const key = `count-${inside}-${capacity}`
  ensureGridTexture(textures, key, () => countGrid(inside, capacity))
  return key
}

/**
 * Gets the texture key of an activity icon, drawing it on first use.
 *
 * @param textures - The Phaser texture manager.
 * @param icon - The icon.
 * @returns The texture key.
 */
export function iconTexture(textures: Phaser.Textures.TextureManager, icon: IconName): string {
  const key = `icon-${icon}`
  ensureGridTexture(textures, key, () => ICONS[icon])
  return key
}

/**
 * Texture key of a progress bar with `filled` pixels done.
 *
 * @param textures - The Phaser texture manager.
 * @param filled - The number of pixels done.
 * @returns The texture key.
 */
export function barTexture(textures: Phaser.Textures.TextureManager, filled: number): string {
  const key = `bar-${filled}`
  ensureGridTexture(textures, key, () => barGrid(filled))
  return key
}

/**
 * A texture painted from one grid, drawn on first use.
 *
 * @param textures - The Phaser texture manager.
 * @param key - The texture key.
 * @param make - Builds the grid; called only when the texture does not exist.
 */
function ensureGridTexture(textures: Phaser.Textures.TextureManager, key: string, make: () => PixelGrid): void {
  if (textures.exists(key)) return
  const grid = make()
  const texture = textures.createCanvas(key, grid[0]!.length, grid.length)!
  paint(texture.getContext(), grid, 0, 0)
  texture.refresh()
}
