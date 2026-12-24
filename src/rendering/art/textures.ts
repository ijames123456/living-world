/** Builds the textures the scene draws from: the tile atlas and one walk sheet per kind of human. */
import type * as Phaser from 'phaser'
import {
  ANIMAL_FRAMES,
  ANIMAL_PALETTE,
  ANIMAL_SIZE,
  ART_SIZE,
  FACINGS,
  HAIR_COLOURS,
  HUMAN_PALETTE,
  HUMAN_SIZE,
  ICONS,
  PALETTE,
  TERRAIN_PALETTE,
  TERRAIN_SIZE,
  POSES,
  WALK_FRAMES,
  barGrid,
  countGrid,
  humanGrid,
  poseGrid,
  type AnimalKind,
  type Facing,
  type Look,
  type IconName,
  type PixelGrid,
  type Pose,
} from './pixels'
import type { Sex } from '../../simulation/engine/types'
import { SHEET_COLUMNS, SHEET_TILES } from './sprites'

export const SHEET_KEY = 'tiny-town'
export const ATLAS_KEY = 'tiles'
export const TERRAIN_KEY = 'terrain'

/** Tiles in one row of the terrain sheet. */
const TERRAIN_COLUMNS = 16

/**
 * Draws a pixel grid on a canvas, one pixel per grid cell.
 *
 * @param context - The canvas context to draw on.
 * @param grid - The pixel grid.
 * @param left - The left edge on the canvas, in pixels.
 * @param top - The top edge on the canvas, in pixels.
 * @param colours - The colour of each palette key.
 */
function paint(
  context: CanvasRenderingContext2D,
  grid: PixelGrid,
  left: number,
  top: number,
  colours: Readonly<Record<string, string>> = PALETTE,
): void {
  grid.forEach((row, y) => {
    let x = 0
    for (const key of row) {
      const colour = colours[key]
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
 * The pack's sheet cut into tiles, for the shelter; frame n is tile n.
 *
 * @param textures - The Phaser texture manager; the pack sheet must be loaded.
 */
export function buildAtlas(textures: Phaser.Textures.TextureManager): void {
  const sheet = textures.get(SHEET_KEY).getSourceImage() as HTMLImageElement
  const rows = Math.ceil(SHEET_TILES / SHEET_COLUMNS)
  const atlas = textures.createCanvas(ATLAS_KEY, SHEET_COLUMNS * ART_SIZE, rows * ART_SIZE)!
  atlas.getContext().drawImage(sheet, 0, 0)
  for (let i = 0; i < SHEET_TILES; i++) atlas.add(i, 0, column(i), row(i), ART_SIZE, ART_SIZE)
  atlas.refresh()
}

/**
 * Paints the terrain sheet: one frame per picture, in rows.
 *
 * @param textures - The Phaser texture manager.
 * @param pictures - The pictures in frame order.
 */
export function buildTerrainTexture(textures: Phaser.Textures.TextureManager, pictures: readonly PixelGrid[]): void {
  const height = Math.ceil(pictures.length / TERRAIN_COLUMNS) * TERRAIN_SIZE
  const sheet = textures.createCanvas(TERRAIN_KEY, TERRAIN_COLUMNS * TERRAIN_SIZE, height)!
  const context = sheet.getContext()
  pictures.forEach((grid, frame) => {
    const left = (frame % TERRAIN_COLUMNS) * TERRAIN_SIZE
    const top = Math.floor(frame / TERRAIN_COLUMNS) * TERRAIN_SIZE
    paint(context, grid, left, top, TERRAIN_PALETTE)
    sheet.add(frame, 0, left, top, TERRAIN_SIZE, TERRAIN_SIZE)
  })
  sheet.refresh()
}

/**
 * Texture key of an animal's sheet, drawn on first use: standing, then the walk frames.
 *
 * @param textures - The Phaser texture manager.
 * @param kind - The animal.
 * @returns The texture key.
 */
export function animalTexture(textures: Phaser.Textures.TextureManager, kind: AnimalKind): string {
  const key = `animal-${kind}`
  if (textures.exists(key)) return key
  const frames = ANIMAL_FRAMES[kind]
  const sheet = textures.createCanvas(key, frames.length * ANIMAL_SIZE, ANIMAL_SIZE)!
  const context = sheet.getContext()
  frames.forEach((grid, frame) => {
    paint(context, grid, frame * ANIMAL_SIZE, 0, ANIMAL_PALETTE)
    sheet.add(frame, 0, frame * ANIMAL_SIZE, 0, ANIMAL_SIZE, ANIMAL_SIZE)
  })
  sheet.refresh()
  return key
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

/** What picks the sheet of a human. */
export interface HumanKind extends Look {
  /** Absent when population is off. */
  readonly sex?: Sex | undefined
  readonly child: boolean
}

/**
 * Texture key of a human's walk sheet, drawn on first use.
 *
 * @param textures - The Phaser texture manager.
 * @param kind - The hair, sex and age.
 * @returns The texture key.
 */
export function humanTexture(textures: Phaser.Textures.TextureManager, kind: HumanKind): string {
  const { style, colour, sex, child } = kind
  const key = `human-${style}-${colour}${sex === 'female' ? '-female' : ''}${child ? '-child' : ''}`
  if (!textures.exists(key)) drawHumanSheet(textures, key, kind)
  return key
}

/**
 * Draws every walk frame and pose of one kind of human on a new sheet.
 *
 * @param textures - The Phaser texture manager.
 * @param key - The texture key of the sheet.
 * @param kind - The hair, sex and age.
 */
function drawHumanSheet(textures: Phaser.Textures.TextureManager, key: string, kind: HumanKind): void {
  const frames = FACINGS.length * (WALK_FRAMES + POSES.length)
  const sheet = textures.createCanvas(key, frames * HUMAN_SIZE, HUMAN_SIZE)!
  const context = sheet.getContext()
  const colours = { ...HUMAN_PALETTE, ...HAIR_COLOURS[kind.colour] }
  /**
   * Paints one grid into a frame of the sheet and registers the frame.
   *
   * @param frame - The frame index on the sheet.
   * @param grid - The pixel grid.
   */
  const draw = (frame: number, grid: PixelGrid) => {
    paint(context, grid, frame * HUMAN_SIZE, 0, colours)
    sheet.add(frame, 0, frame * HUMAN_SIZE, 0, HUMAN_SIZE, HUMAN_SIZE)
  }
  for (const facing of FACINGS) {
    for (let step = 0; step < WALK_FRAMES; step++) draw(humanFrame(facing, step), humanGrid(facing, step, kind))
    for (const pose of POSES) draw(poseFrame(facing, pose), poseGrid(facing, pose, kind))
  }
  sheet.refresh()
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
