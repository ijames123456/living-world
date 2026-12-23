/**
 * Pictures of humans, 32 x 32 and drawn at half size in a 16 pixel tile. A man wears a hide
 * loincloth, a woman a hide dress (no coloured shirts); hair tells people apart.
 */
import type { Sex } from '../../simulation/engine/types'
import { hairBack, hairBehind, hairFront, hairSide, type HairSpot, type HairStyle } from './humanHair'
import { mirror, type PixelGrid } from './pixelGrid'
import { Picture, type Layer, type Point } from './shapes'

export type Facing = 'down' | 'left' | 'right' | 'up'

export const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up']

export const HUMAN_SIZE = 32

/** Hair (`h`, `H`) is added per human, see `HAIR_COLOURS`. */
export const HUMAN_PALETTE: Readonly<Record<string, string>> = {
  o: '#2e1c22',
  s: '#e8a87a',
  S: '#c07e5a',
  f: '#96683c',
  F: '#b8894f',
  g: '#6c4828',
  b: '#e8d9b5',
  e: '#181014',
  w: '#fff4d6',
}

/** Where one foot is: its offset from standing and how far it is off the ground. */
interface Foot {
  readonly x: number
  readonly lift: number
}

/** The points an arm goes through, from the shoulder to the hand. */
export type Arm = readonly Point[]

/** How the body is held in one picture. */
export interface Stance {
  /** Front and back: the arm on the left of the picture. Side: the arm behind the body. */
  readonly first: Arm
  /** Front and back: the arm on the right, already mirrored. Side: the arm in front. */
  readonly second: Arm
  /** The two feet, in the order of the arms. */
  readonly feet: readonly [Foot, Foot]
  /** Rows the upper body is moved down; negative lifts it. */
  readonly drop: number
}

/**
 * Mirrors an arm of the left side to the right side of a front or back picture. The brush is 3
 * pixels wide, so its left edge moves to `HUMAN_SIZE - 3 - x`.
 *
 * @param arm - The arm on the left.
 * @returns The arm on the right.
 */
export const otherArm = (arm: Arm): Arm => arm.map(([x, y]) => [HUMAN_SIZE - 3 - x, y] as const)

export const HANGING: Arm = [[7, 15], [7, 21]]
const SWUNG: Arm = [[7, 15], [7, 18]]
export const SIDE_ARM: Arm = [[14, 15], [14, 21]]
const SIDE_FORTH: Arm = [[14, 15], [19, 20]]
const SIDE_BACK: Arm = [[14, 15], [9, 20]]

const DOWN: Foot = { x: 0, lift: 0 }
const UP: Foot = { x: 0, lift: 2 }

export const STILL_FEET: readonly [Foot, Foot] = [DOWN, DOWN]

/** Standing, a step, passing, the other step, passing: front and back view. */
const FRONT_WALK: readonly Stance[] = [
  { first: HANGING, second: otherArm(HANGING), feet: STILL_FEET, drop: 0 },
  { first: SWUNG, second: otherArm(HANGING), feet: [DOWN, { x: 0, lift: 3 }], drop: 0 },
  { first: HANGING, second: otherArm(HANGING), feet: [DOWN, UP], drop: -1 },
  { first: HANGING, second: otherArm(SWUNG), feet: [{ x: 0, lift: 3 }, DOWN], drop: 0 },
  { first: HANGING, second: otherArm(HANGING), feet: [UP, DOWN], drop: -1 },
]

/** The same seen from the side, facing right. */
const SIDE_WALK: readonly Stance[] = [
  { first: SIDE_ARM, second: SIDE_ARM, feet: STILL_FEET, drop: 0 },
  { first: SIDE_FORTH, second: SIDE_BACK, feet: [{ x: -4, lift: 0 }, { x: 4, lift: 0 }], drop: 0 },
  { first: SIDE_ARM, second: SIDE_ARM, feet: [{ x: -1, lift: 2 }, DOWN], drop: -1 },
  { first: SIDE_BACK, second: SIDE_FORTH, feet: [{ x: 4, lift: 0 }, { x: -4, lift: 0 }], drop: 0 },
  { first: SIDE_ARM, second: SIDE_ARM, feet: [DOWN, { x: -1, lift: 2 }], drop: -1 },
]

export const WALK_FRAMES = FRONT_WALK.length

/** Who is drawn. */
export interface Person {
  readonly sex?: Sex | undefined
  readonly child?: boolean | undefined
  /** Absent draws the first style of the sex. */
  readonly style?: HairStyle | undefined
}

/**
 * Paints one arm.
 *
 * @param picture - The picture.
 * @param arm - The points of the arm.
 * @param key - The skin, shaded for an arm behind the body.
 * @param dy - Rows the arm is moved down.
 */
function paintArm(picture: Picture, arm: Arm, key: string, dy: number): void {
  picture.part((p) => p.stroke(key, 3, ...arm), { dy })
}

/**
 * Paints the legs and feet of a front or back picture.
 *
 * @param picture - The picture.
 * @param stance - The stance, which gives the feet and how low the body is.
 */
function frontLegs(picture: Picture, { feet, drop }: Stance): void {
  const top = 23 + Math.max(drop, 0)
  feet.forEach(({ lift }, side) => {
    const x = 11 + side * 6
    picture.part((p) => {
      p.rect('s', [x, top - 1], [x + 3, 28 - lift])
      p.rect('S', [x + side * 3, top - 1], [x + side * 3, 28 - lift])
      p.rect('g', [x - 1 + side, 29 - lift], [x + 3 + side, 30 - lift])
    })
  })
}

/**
 * Paints the legs and feet of a side picture.
 *
 * @param picture - The picture.
 * @param stance - The stance.
 */
function sideLegs(picture: Picture, { feet, drop }: Stance): void {
  const hip = 22 + Math.max(drop, 0)
  feet.forEach(({ x, lift }, near) => {
    picture.part((p) => {
      p.stroke(near ? 's' : 'S', 3, [14, hip], [14 + x, 26 - lift])
      p.rect('g', [13 + x, 29 - lift], [17 + x, 30 - lift])
    })
  })
}

/**
 * Paints the dress of a woman, front or back, or the loincloth of a man.
 *
 * @param p - The layer.
 * @param female - Whether to draw the dress.
 */
function frontHide(p: Layer, female: boolean): void {
  if (female) {
    p.rect('f', [10, 16], [21, 21])
    p.rect('f', [9, 22], [22, 25])
    p.stroke('f', 3, [10, 15], [19, 15])
    p.dots('F', [11, 16], [12, 17], [11, 18], [13, 23], [11, 24])
    p.rect('g', [10, 20], [21, 20])
    p.rect('g', [21, 17], [21, 25])
    p.dots('b', [15, 20], [16, 20])
    p.dots('g', [11, 25], [15, 25], [16, 25], [20, 25])
    return
  }
  p.rect('f', [10, 21], [21, 23])
  p.rect('f', [12, 24], [19, 25])
  p.rect('f', [14, 26], [17, 26])
  p.rect('g', [10, 21], [21, 21])
  p.dots('b', [15, 21], [16, 21])
  p.dots('F', [12, 22], [13, 23], [15, 24])
  p.dots('g', [18, 23], [19, 22], [17, 25])
}

/**
 * Paints the torso of a front or back picture with its hide.
 *
 * @param picture - The picture.
 * @param female - Whether to draw a woman.
 * @param facing - Front (`down`) or back (`up`).
 * @param dy - Rows the body is moved down.
 */
function frontTorso(picture: Picture, female: boolean, facing: Facing, dy: number): void {
  picture.part((p) => {
    p.rect('s', [10, 15], [21, 22])
    p.rect('S', [21, 15], [21, 22])
  }, { dy })
  if (!female && facing === 'down') {
    picture.part((p) => p.dots('S', [13, 17], [14, 17], [17, 17], [18, 17], [15, 19], [16, 19]), { dy, outline: false })
  }
  picture.part((p) => frontHide(p, female), { dy })
  if (female) return
  // The strap over one shoulder, seen across the chest or the back.
  picture.part((p) => {
    p.stroke('g', 1, [11, 15], [18, 20])
    p.dots('b', [14, 17])
  }, { dy, outline: false })
}

/**
 * Paints the face of a front picture.
 *
 * @param picture - The picture.
 * @param dy - Rows the head is moved down.
 */
function frontFace(picture: Picture, dy: number): void {
  picture.part((p) => {
    p.rect('e', [12, 10], [13, 11])
    p.rect('e', [18, 10], [19, 11])
    p.dots('w', [12, 10], [18, 10])
    p.dots('S', [15, 12], [16, 12])
    p.dots('o', [15, 14], [16, 14])
  }, { dy, outline: false })
}

/**
 * Paints a human seen from the front or from behind.
 *
 * @param facing - `down` or `up`.
 * @param stance - How the body is held.
 * @param spot - The hair and sex.
 * @returns The picture.
 */
function frontView(facing: Facing, stance: Stance, spot: HairSpot): Picture {
  const picture = new Picture(HUMAN_SIZE)
  const { dy } = spot
  const back = facing === 'up'
  if (!back) hairBehind(picture, spot)
  frontLegs(picture, stance)
  frontTorso(picture, spot.female, facing, dy)
  for (const arm of [stance.first, stance.second]) paintArm(picture, arm, 's', dy)
  picture.part((p) => p.oval('s', [15.5, 9], [6, 6]), { dy })
  if (back) {
    hairBack(picture, spot)
    return picture
  }
  hairFront(picture, spot)
  frontFace(picture, dy)
  return picture
}

/**
 * Paints the torso of a side picture with its hide.
 *
 * @param picture - The picture.
 * @param female - Whether to draw a woman.
 * @param dy - Rows the body is moved down.
 */
function sideTorso(picture: Picture, female: boolean, dy: number): void {
  picture.part((p) => {
    p.rect('s', [12, 15], [19, 22])
    p.rect('S', [12, 15], [12, 22])
  }, { dy })
  picture.part((p) => {
    if (female) {
      p.rect('f', [12, 15], [19, 21])
      p.rect('f', [11, 22], [20, 25])
      p.rect('g', [12, 20], [19, 20])
      p.dots('F', [13, 16], [14, 23], [17, 24])
      return
    }
    p.rect('f', [12, 21], [19, 24])
    p.rect('f', [16, 25], [19, 26])
    p.rect('g', [12, 21], [19, 21])
    p.dots('F', [14, 22], [17, 24])
  }, { dy })
}

/**
 * Paints a human seen from the side, facing right.
 *
 * @param stance - How the body is held.
 * @param spot - The hair and sex.
 * @returns The picture.
 */
function sideView(stance: Stance, spot: HairSpot): Picture {
  const picture = new Picture(HUMAN_SIZE)
  const { dy } = spot
  paintArm(picture, stance.first, 'S', dy)
  sideLegs(picture, stance)
  sideTorso(picture, spot.female, dy)
  picture.part((p) => {
    p.oval('s', [16, 9], [6, 6])
    p.dots('s', [22, 10], [22, 11])
  }, { dy })
  hairSide(picture, spot)
  picture.part((p) => {
    p.rect('e', [19, 10], [20, 11])
    p.dots('w', [19, 10])
    p.dots('o', [19, 14], [20, 14])
    p.dots('S', [15, 10], [15, 11])
  }, { dy, outline: false })
  paintArm(picture, stance.second, 's', dy)
  return picture
}

/**
 * Rows of torso and leg a child lacks, spread out so that a slanting arm stays joined. Cut from
 * the finished picture, so the head is kept and the feet stay put.
 */
const CHILD_ROWS: readonly number[] = [16, 19, 21, 25]

/**
 * A child is shorter by the rows of `CHILD_ROWS`, with the same head.
 *
 * @param grid - The finished adult picture.
 * @param drop - Rows the body is moved down; a bent body is cut lower, above its feet.
 * @returns The child picture.
 */
function shrunk(grid: PixelGrid, drop: number): PixelGrid {
  const cut = new Set(CHILD_ROWS.map((y) => y + Math.min(Math.max(drop, 0), 2)))
  const blank = new Array<string>(CHILD_ROWS.length).fill('.'.repeat(HUMAN_SIZE))
  return [...blank, ...grid.filter((_, y) => !cut.has(y))]
}

/**
 * Draws a human held a given way. `left` is the mirror of `right`.
 *
 * @param facing - The way the human faces.
 * @param stance - How the body is held; a side stance for `left` and `right`.
 * @param person - Who is drawn.
 * @returns The pixel grid.
 */
export function figure(facing: Facing, stance: Stance, person: Person): PixelGrid {
  if (facing === 'left') return mirror(figure('right', stance, person))
  const female = person.sex === 'female'
  const style = person.style ?? (female ? 'long' : 'short')
  const spot: HairSpot = { style, female, dy: stance.drop }
  const grid = (facing === 'right' ? sideView(stance, spot) : frontView(facing, stance, spot)).grid()
  return person.child ? shrunk(grid, stance.drop) : grid
}

/**
 * Builds the walking picture of a human.
 *
 * @param facing - The way the human faces.
 * @param step - The walk frame: 0 stands, 1 to 4 go through one stride with each foot.
 * @param person - Who is drawn.
 * @returns The pixel grid.
 */
export function humanGrid(facing: Facing, step: number, person: Person = {}): PixelGrid {
  const walk = facing === 'left' || facing === 'right' ? SIDE_WALK : FRONT_WALK
  return figure(facing, walk[step]!, person)
}
