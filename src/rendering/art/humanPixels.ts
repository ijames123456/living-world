import type { Sex } from '../../simulation/engine/types'
import { ART_SIZE, mirror, overlay, type PixelGrid } from './pixelGrid'

export type Facing = 'down' | 'left' | 'right' | 'up'

export const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up']

const FRONT: PixelGrid = [
  '................',
  '.....oooooo.....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '....ohsssshoo...',
  '....osossoso....',
  '....osssssso....',
  '.....oooooo.....',
  '...occcccccco...',
  '..osoccccccoso..',
  '..osoccccccoso..',
  '...oocccccccoo..',
]

const BACK: PixelGrid = [
  '................',
  '.....oooooo.....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '.....oooooo.....',
  '...occcccccco...',
  '..osoccccccoso..',
  '..osoccccccoso..',
  '...oocccccccoo..',
]

const SIDE: PixelGrid = [
  '................',
  '.....oooooo.....',
  '....ohhhhhho....',
  '....ohhhhhho....',
  '....ohhhsssso...',
  '....ohhhssoso...',
  '....ohhsssssso..',
  '.....oooooooo...',
  '.....occccco....',
  '.....ocsccco....',
  '.....ocsccco....',
  '.....occccco....',
]

/** A female is told apart by long hair and a dress (T-043). The hair is laid over the body rows. */
const LOCKS = '   oh      ho   '
const HAIR_FRONT = { 3: LOCKS, 4: LOCKS, 5: LOCKS, 6: LOCKS, 7: LOCKS, 8: LOCKS, 9: '    h      h    ' }
const HAIR_BACK = {
  3: LOCKS,
  4: LOCKS,
  5: LOCKS,
  6: LOCKS,
  7: '   ohhhhhhhho   ',
  8: '   ohhhhhhhho   ',
  9: '    ohhhhhho    ',
}
const TAIL = '   oh           '
const HAIR_SIDE = { 3: TAIL, 4: TAIL, 5: TAIL, 6: TAIL, 7: '   ohhh         ', 8: '   ohho         ', 9: '    oho         ' }

/** The flared skirt of the dress, in the shirt colour, at the waist and one row below. */
const SKIRT_FRONT = ['   occcccccco   ', '  occcccccccco  ']
const SKIRT_SIDE = ['    occcccco    ', '   occcccccco   ']
const SKIRTS: Readonly<Record<Facing, PixelGrid>> = {
  down: SKIRT_FRONT,
  up: SKIRT_FRONT,
  right: SKIRT_SIDE,
  left: mirror(SKIRT_SIDE),
}
const WAIST_ROW = 11

/** Standing legs; also used by the poses. */
export const STAND_LEGS: PixelGrid = [
  '....oppooppo....',
  '....oppooppo....',
  '....ooo..ooo....',
  '................',
]

/** Front and back view, one foot off the ground: the left one of the picture. */
const LIFT_LEGS: PixelGrid = [
  '....oppooppo....',
  '....ooo..ppo....',
  '.........ooo....',
  '................',
]

/** Legs of the walk frames seen from the front or the back: standing, then each foot lifted. */
const FRONT_LEGS: readonly PixelGrid[] = [STAND_LEGS, LIFT_LEGS, mirror(LIFT_LEGS)]

/** The same seen from the side, facing right: standing, a long stride, the back foot lifted. */
const SIDE_LEGS: readonly PixelGrid[] = [
  STAND_LEGS,
  [
    '....oppppppo....',
    '...opo....opo...',
    '...ooo....ooo...',
    '................',
  ],
  [
    '.....opppo......',
    '....oooppo......',
    '.......ooo......',
    '................',
  ],
]

/**
 * The hand that swings, per walk frame. Rows 11 and 12 only: a child keeps them, and they are
 * laid over the skirt.
 */
const FRONT_ARMS: readonly Readonly<Record<number, string>>[] = [
  {},
  { 11: '           oso  ', 12: '            o   ' },
  { 11: '  oso           ', 12: '   o            ' },
]
const SIDE_ARMS: readonly Readonly<Record<number, string>>[] = [{}, { 11: '         s      ' }, { 11: '      s         ' }]

/** The body rows of each facing. */
const BODIES: Readonly<Record<Facing, PixelGrid>> = {
  down: FRONT,
  up: BACK,
  right: SIDE,
  left: mirror(SIDE),
}

const FEMALE_SIDE = overlay(SIDE, HAIR_SIDE)

const FEMALE_BODIES: Readonly<Record<Facing, PixelGrid>> = {
  down: overlay(FRONT, HAIR_FRONT),
  up: overlay(BACK, HAIR_BACK),
  right: FEMALE_SIDE,
  left: mirror(FEMALE_SIDE),
}

/**
 * Picks the body rows for a sex.
 * A human with no sex (population off) is drawn as before.
 *
 * @param sex - The sex; absent when population is off.
 * @returns The body rows of each facing.
 */
export const bodiesOf = (sex?: Sex) => (sex === 'female' ? FEMALE_BODIES : BODIES)

export const WALK_FRAMES = FRONT_LEGS.length

/**
 * A female wears the skirt over bare legs; `drop` is how far a pose has lowered the waist.
 *
 * @param grid - The body rows.
 * @param facing - The way the human faces.
 * @param sex - The sex; only a female is dressed.
 * @param drop - How many rows the waist is lowered.
 * @returns The dressed grid, or `grid` unchanged when not female.
 */
export function dressed(grid: PixelGrid, facing: Facing, sex: Sex | undefined, drop: number): PixelGrid {
  if (sex !== 'female') return grid
  const [waist, hem] = SKIRTS[facing]
  const bare = grid.map((row) => row.replaceAll('p', 's'))
  return overlay(bare, { [WAIST_ROW + drop]: waist!, [WAIST_ROW + drop + 1]: hem! })
}

/** Rows of torso a child lacks. Cut from the finished picture, so hair, skirt, arms and feet stay put. */
const CHILD_CUT = 2
const TORSO_ROW = 9

/**
 * A child is `CHILD_CUT` pixels shorter, with the same head; the feet stay on the ground. `drop` as in `dressed`.
 *
 * @param grid - The finished adult picture.
 * @param child - Whether to shrink it.
 * @param drop - How many rows the waist is lowered.
 * @returns The child picture, or `grid` unchanged for an adult.
 */
export function shrunk(grid: PixelGrid, child: boolean, drop: number): PixelGrid {
  if (!child) return grid
  const cut = TORSO_ROW + drop
  return [...new Array<string>(CHILD_CUT).fill('.'.repeat(ART_SIZE)), ...grid.slice(0, cut), ...grid.slice(cut + CHILD_CUT)]
}

/**
 * Builds the walking picture of a human.
 *
 * @param facing - The way the human faces.
 * @param step - The walk frame: 0 stands, 1 and 2 are the two steps.
 * @param sex - The sex, which picks body, hair and dress.
 * @param child - Whether to draw a child, a smaller human.
 * @returns The pixel grid.
 */
export function humanGrid(facing: Facing, step: number, sex?: Sex, child = false): PixelGrid {
  if (facing === 'left') return mirror(humanGrid('right', step, sex, child))
  const side = facing === 'right'
  const legs = (side ? SIDE_LEGS : FRONT_LEGS)[step]!
  const arms = (side ? SIDE_ARMS : FRONT_ARMS)[step]!
  return shrunk(overlay(dressed([...bodiesOf(sex)[facing], ...legs], facing, sex, 0), arms), child, 0)
}
