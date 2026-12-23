import { figure, HANGING, HUMAN_SIZE, otherArm, SIDE_ARM, STILL_FEET, type Arm, type Facing, type Person, type Stance } from './humanPixels'
import type { PixelGrid } from './pixelGrid'

/**
 * Body poses of a human at work, beside the walk frames. `bend` and `scoop` are bent over, the
 * second with the hands at work; `raise` and `strike` are a blow; `wave` is a gesture; `lie` is asleep on the back.
 */
export const POSES = ['bend', 'scoop', 'raise', 'strike', 'wave', 'lie'] as const
export type Pose = (typeof POSES)[number]

/** Rows the body is lowered when bent over. */
const BENT = 3

/**
 * A pose of the front or back view with both arms alike.
 *
 * @param arm - The arm on the left of the picture.
 * @param drop - Rows the body is lowered.
 * @returns The stance.
 */
const both = (arm: Arm, drop = 0): Stance => ({ first: arm, second: otherArm(arm), feet: STILL_FEET, drop })

/**
 * A pose of the side view.
 *
 * @param first - The arm behind the body.
 * @param second - The arm in front.
 * @param drop - Rows the body is lowered.
 * @returns The stance.
 */
const side = (first: Arm, second: Arm, drop = 0): Stance => ({ first, second, feet: STILL_FEET, drop })

const RAISED: Arm = [[7, 15], [5, 10], [6, 5]]
const SIDE_RAISED: Arm = [[14, 15], [10, 11], [7, 5]]
const SIDE_STRUCK: Arm = [[14, 15], [20, 17], [24, 20]]

/** The poses of an upright body: `lie` is the standing picture laid down, see `lying`. */
type Upright = Exclude<Pose, 'lie'>

const FRONT: Readonly<Record<Upright, Stance>> = {
  bend: both([[7, 15], [8, 22]], BENT),
  scoop: both([[7, 15], [8, 19], [12, 22]], BENT),
  raise: both(RAISED),
  strike: both([[7, 15], [8, 20], [12, 21]]),
  wave: { first: HANGING, second: otherArm([[7, 15], [4, 12], [4, 6]]), feet: STILL_FEET, drop: 0 },
}

const SIDE: Readonly<Record<Upright, Stance>> = {
  bend: side(SIDE_ARM, [[14, 15], [18, 22]], BENT),
  scoop: side([[14, 15], [19, 21]], [[14, 15], [22, 21]], BENT),
  raise: side(SIDE_RAISED, SIDE_RAISED),
  strike: side(SIDE_STRUCK, SIDE_STRUCK),
  wave: side(SIDE_ARM, [[14, 15], [21, 14], [23, 7]]),
}

/** The lowest row of a lying body. */
const LYING_BOTTOM = 28

/**
 * Closes the eyes: skin, with a dark line along their lowest row. Only the rows with an eye
 * (`e`) change, so a `w` drawn elsewhere stays.
 *
 * @param grid - A front picture.
 * @returns The same picture with the eyes shut.
 */
function shut(grid: PixelGrid): PixelGrid {
  const lid = grid.findLastIndex((row) => row.includes('e'))
  return grid.map((row, y) => (row.includes('e') ? row.replaceAll(/[ew]/g, y === lid ? 'o' : 's') : row))
}

/**
 * A human asleep on the back, head to the left: the standing front picture turned a quarter
 * and laid near the bottom of its frame. It looks the same whatever the human faced.
 *
 * @param person - Who is drawn.
 * @returns The pixel grid.
 */
function lying(person: Person): PixelGrid {
  const standing: Stance = { first: HANGING, second: otherArm(HANGING), feet: STILL_FEET, drop: 0 }
  const grid = shut(figure('down', standing, person))
  const turned = grid.map((_, y) => grid.map((row) => row[HUMAN_SIZE - 1 - y]!).join(''))
  const drop = LYING_BOTTOM - turned.findLastIndex((row) => /[^.]/.test(row))
  const blank = '.'.repeat(HUMAN_SIZE)
  return turned.map((_, y) => turned[y - drop] ?? blank)
}

/**
 * Builds the picture of a human in a pose other than walking.
 *
 * @param facing - The way the human faces.
 * @param pose - The pose to draw.
 * @param person - Who is drawn.
 * @returns The pixel grid.
 */
export function poseGrid(facing: Facing, pose: Pose, person: Person = {}): PixelGrid {
  if (pose === 'lie') return lying(person)
  const stances = facing === 'left' || facing === 'right' ? SIDE : FRONT
  return figure(facing, stances[pose], person)
}
