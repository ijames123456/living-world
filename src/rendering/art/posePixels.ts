import { figure, HANGING, HUMAN_SIZE, otherArm, SIDE_ARM, STILL_FEET, type Arm, type Facing, type Person, type Stance } from './humanPixels'
import { mirror, type PixelGrid } from './pixelGrid'

/**
 * Body poses of a human at work, beside the walk frames. `bend` and `scoop` are bent over, the
 * second with the hands at work; `raise` and `strike` are a blow; `wave` is a gesture; `lie` is asleep on the back.
 * `breathe` sinks a pixel, `flinch` guards against a bite and `weary` slumps.
 */
export const POSES = ['bend', 'scoop', 'raise', 'strike', 'wave', 'lie', 'breathe', 'flinch', 'weary'] as const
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
  breathe: both(HANGING, 1),
  flinch: both([[7, 15], [6, 19], [10, 13]], -1),
  weary: both([[7, 16], [8, 23]], 2),
}

const SIDE: Readonly<Record<Upright, Stance>> = {
  bend: side(SIDE_ARM, [[14, 15], [18, 22]], BENT),
  scoop: side([[14, 15], [19, 21]], [[14, 15], [22, 21]], BENT),
  raise: side(SIDE_RAISED, SIDE_RAISED),
  strike: side(SIDE_STRUCK, SIDE_STRUCK),
  wave: side(SIDE_ARM, [[14, 15], [21, 14], [23, 7]]),
  breathe: side(SIDE_ARM, SIDE_ARM, 1),
  flinch: side([[14, 15], [18, 18], [21, 12]], [[14, 15], [20, 19], [24, 13]], -1),
  weary: side([[14, 16], [17, 23]], [[14, 16], [18, 23]], 2),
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
 * Half shuts the eyes: the top row of each becomes skin. A back view has none and stays.
 *
 * @param grid - A front or side picture.
 * @returns The same picture with heavy eyes.
 */
function halfShut(grid: PixelGrid): PixelGrid {
  const top = grid.findIndex((row) => row.includes('e'))
  return grid.map((row, y) => (y === top ? row.replaceAll(/[ew]/g, 's') : row))
}

/**
 * Opens the mouth in a gasp, two rows under the eyes. A back view has no eyes and stays.
 *
 * @param grid - A front picture, or a side picture facing right.
 * @param column - The left of the two columns of the mouth.
 * @returns The same picture with the mouth open.
 */
function gasping(grid: PixelGrid, column: number): PixelGrid {
  const eye = grid.findLastIndex((row) => row.includes('e'))
  if (eye < 0) return grid
  const mouth = new Set([eye + 2, eye + 3])
  return grid.map((row, y) => (mouth.has(y) ? `${row.slice(0, column)}oo${row.slice(column + 2)}` : row))
}

/** Where the mouth is, in the front and in the side view. */
const MOUTH = { front: 15, side: 19 }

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
  if (facing === 'left') return mirror(poseGrid('right', pose, person))
  const sideways = facing === 'right'
  const grid = figure(facing, (sideways ? SIDE : FRONT)[pose], person)
  if (pose === 'weary') return halfShut(grid)
  if (pose === 'flinch') return gasping(grid, sideways ? MOUTH.side : MOUTH.front)
  return grid
}
