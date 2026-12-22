/**
 * Pixel art drawn in code, for what the Tiny Town pack lacks (D-072).
 * A grid is a list of rows; each character is a key of the palette, `.` is transparent.
 */
import type { Sex } from '../../simulation/engine/types'

export type PixelGrid = readonly string[]

export const ART_SIZE = 16

/** `c` is the shirt and is replaced by each human's own colour. */
export const PALETTE: Readonly<Record<string, string>> = {
  o: '#3f2631',
  h: '#7a4a35',
  s: '#eaa57b',
  p: '#565a75',
  w: '#3b8fd9',
  l: '#8fd0f5',
  g: '#8b9bb4',
  d: '#5a6988',
  r: '#d9365e',
  y: '#ffd23f',
  e: '#fff4d6',
  k: '#4b4f5c',
  u: '#8a8f9e',
}

export const WATER: PixelGrid = [
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwllwwwwwwwwwwww',
  'wlwwlwwwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwllwwww',
  'wwwwwwwwwlwwlwww',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwwwllwwwwwwwwww',
  'wwwlwwlwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwllw',
  'wwwwwwwwwwwwwwww',
]

/** Drawn over grass. */
export const ROCK: PixelGrid = [
  '................',
  '................',
  '................',
  '......oooo......',
  '....ooggggoo....',
  '...oggggggggo...',
  '..oggggggggdgo..',
  '..ogggggggddgo..',
  '.oggggdggggddgo.',
  '.ogggddggggdddo.',
  '.oggggggggddddo.',
  '.odggggggdddddo.',
  '..oddddddddddo..',
  '...oooooooooo...',
  '................',
  '................',
]

/** Drawn over the pack's bush while it has food. */
export const BERRIES: PixelGrid = [
  '................',
  '................',
  '................',
  '................',
  '......rr........',
  '......rr........',
  '..........rr....',
  '..........rr....',
  '....rr..........',
  '....rr..........',
  '........rr......',
  '........rr......',
  '................',
  '................',
  '................',
  '................',
]

/** Bright yellow, so deer stand out on grass. Faces right. */
export const DEER: PixelGrid = [
  '................',
  '.........o...o..',
  '.........oo.oo..',
  '..........ooo...',
  '..........oyyo..',
  '.........oyyoyo.',
  '.........oyyyyyo',
  '.ooooooooyyoooo.',
  'oeyyyyyyyyyo....',
  'oeyyyyyyyyyo....',
  '.oyyyeeeyyyo....',
  '.oyooooooyyo....',
  '.oyo....oyoyo...',
  '.oyo....oyoyo...',
  '.ooo....ooooo...',
  '................',
]

/** Dark grey, low and long-snouted, so a wolf is never mistaken for a deer. Faces right. */
export const WOLF: PixelGrid = [
  '................',
  '................',
  '..........o.o...',
  '.........okokoo.',
  '.........okkkkko',
  '.o.......okkrkko',
  '.oo.oooookkkkoo.',
  '..okkkkkkkkkoo..',
  'okkkkkkkkkkkko..',
  'okkkkkkkkkkko...',
  '.okkkkuuukkko...',
  '..okkkkkkkkko...',
  '..okok...okok...',
  '..okok...okok...',
  '..ooo....ooo....',
  '................',
]

export type Facing = 'down' | 'left' | 'right' | 'up'

export const FACINGS: readonly Facing[] = ['down', 'left', 'right', 'up']

/**
 * Flips a pixel grid left to right.
 *
 * @param grid - The grid to flip.
 * @returns A new grid, mirrored.
 */
const mirror = (grid: PixelGrid): PixelGrid => grid.map((row) => [...row].reverse().join(''))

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

/** Legs for the two walking frames; frame 0 is also the standing pose. */
const LEGS: readonly PixelGrid[] = [
  [
    '....oppooppo....',
    '....oppooppo....',
    '....ooo..ooo....',
    '................',
  ],
  [
    '....oppooppo....',
    '....ooo..ppo....',
    '.........ooo....',
    '................',
  ],
]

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

/** A human with no sex (population off) is drawn as before. */
const bodiesOf = (sex?: Sex) => (sex === 'female' ? FEMALE_BODIES : BODIES)

export const WALK_FRAMES = LEGS.length

/** A female wears the skirt over bare legs; `drop` is how far a pose has lowered the waist. */
function dressed(grid: PixelGrid, facing: Facing, sex: Sex | undefined, drop: number): PixelGrid {
  if (sex !== 'female') return grid
  const [waist, hem] = SKIRTS[facing]
  const bare = grid.map((row) => row.replaceAll('p', 's'))
  return overlay(bare, { [WAIST_ROW + drop]: waist!, [WAIST_ROW + drop + 1]: hem! })
}

/** Rows of torso a child lacks. Cut from the finished picture, so hair, skirt, arms and feet stay put. */
const CHILD_CUT = 2
const TORSO_ROW = 9

/** A child is `CHILD_CUT` pixels shorter, with the same head; the feet stay on the ground. `drop` as in `dressed`. */
function shrunk(grid: PixelGrid, child: boolean, drop: number): PixelGrid {
  if (!child) return grid
  const cut = TORSO_ROW + drop
  return [...new Array<string>(CHILD_CUT).fill('.'.repeat(ART_SIZE)), ...grid.slice(0, cut), ...grid.slice(cut + CHILD_CUT)]
}

/**
 * Builds the walking picture of a human.
 *
 * @param facing - The way the human faces.
 * @param step - The walk frame, an index into the leg rows.
 * @param sex - The sex, which picks body, hair and dress.
 * @param child - Whether to draw a child, a smaller human.
 * @returns The pixel grid.
 */
export function humanGrid(facing: Facing, step: number, sex?: Sex, child = false): PixelGrid {
  return shrunk(dressed([...bodiesOf(sex)[facing], ...LEGS[step]!], facing, sex, 0), child, 0)
}

/** Characters of the shelter counter, 3 x 5 pixels each. */
const GLYPHS: Readonly<Record<string, PixelGrid>> = {
  '0': ['eee', 'e.e', 'e.e', 'e.e', 'eee'],
  '1': ['.e.', 'ee.', '.e.', '.e.', 'eee'],
  '2': ['eee', '..e', 'eee', 'e..', 'eee'],
  '3': ['eee', '..e', 'eee', '..e', 'eee'],
  '4': ['e.e', 'e.e', 'eee', '..e', '..e'],
  '5': ['eee', 'e..', 'eee', '..e', 'eee'],
  '6': ['eee', 'e..', 'eee', 'e.e', 'eee'],
  '7': ['eee', '..e', '..e', '..e', '..e'],
  '8': ['eee', 'e.e', 'eee', 'e.e', 'eee'],
  '9': ['eee', 'e.e', 'eee', '..e', 'eee'],
  '/': ['..e', '..e', '.e.', 'e..', 'e..'],
}

/** The `inside/capacity` label of a shelter (D-080): light digits on a dark plate. */
export function countGrid(inside: number, capacity: number): PixelGrid {
  const glyphs = [...`${inside}/${capacity}`].map((key) => GLYPHS[key]!)
  const rows = Array.from({ length: 5 }, (_, y) => `o${glyphs.map((glyph) => glyph[y]!.replaceAll('.', 'o')).join('o')}o`)
  const edge = 'o'.repeat(rows[0]!.length)
  return [edge, ...rows, edge]
}

/** Body poses of a human at work, beside the walk frames. */
export const POSES = ['bend', 'reach'] as const
export type Pose = (typeof POSES)[number]

/** `patch` laid over `grid`: a space keeps the pixel under it. */
function overlay(grid: PixelGrid, patch: Readonly<Record<number, string>>): PixelGrid {
  return grid.map((row, y) => {
    const over = patch[y]
    return over ? [...row].map((key, x) => (over[x] === ' ' ? key : over[x]!)).join('') : row
  })
}

/** Both hands raised beside the head, seen from the front or the back. */
const ARMS_UP = {
  5: '  os        so  ',
  6: '  os        so  ',
  7: '  oso      oso  ',
  8: '   o        o   ',
  9: '  ..        ..  ',
  10: '  ..        ..  ',
}

/** One arm held out in front, facing right. */
const ARM_OUT = {
  8: '           ooo  ',
  9: '           sso  ',
  10: '           ooo  ',
}

/** The inner lock of long hair, put back where the raised arms cross it. */
const LOCK_INNER = '    h      h    '
const HAIR_BESIDE_ARMS = { 5: LOCK_INNER, 6: LOCK_INNER, 7: LOCK_INNER, 8: LOCK_INNER }

/**
 * Builds the picture of a human reaching up or out to gather.
 *
 * @param facing - The way the human faces.
 * @param sex - The sex, which picks body, hair and dress.
 * @returns The pixel grid.
 */
function reachGrid(facing: Facing, sex?: Sex): PixelGrid {
  if (facing === 'left') return mirror(reachGrid('right', sex))
  if (facing === 'right') return overlay(humanGrid('right', 0, sex), ARM_OUT)
  const raised = overlay(humanGrid(facing, 0, sex), ARMS_UP)
  return sex === 'female' ? overlay(raised, HAIR_BESIDE_ARMS) : raised
}

/**
 * Builds the picture of a human in a pose other than walking.
 *
 * @param facing - The way the human faces.
 * @param pose - The pose to draw.
 * @param sex - The sex, which picks body, hair and dress.
 * @param child - Whether to draw a child, a smaller human.
 * @returns The pixel grid.
 */
export function poseGrid(facing: Facing, pose: Pose, sex?: Sex, child = false): PixelGrid {
  if (pose === 'reach') return shrunk(reachGrid(facing, sex), child, 0)
  // Bent: the body one pixel lower on shorter legs; the feet stay where they stand.
  const [, shin, foot, gap] = LEGS[0]!
  const bent = dressed(['................', ...bodiesOf(sex)[facing], shin!, foot!, gap!], facing, sex, 1)
  return shrunk(bent, child, 1)
}

/** Small pictures over a human's head that say what it is doing. */
export const ICONS = {
  drop: ['...o...', '..olo..', '.olwwo.', 'olwwwwo', 'owwwwwo', '.owwwo.', '..ooo..'],
  berry: ['....oo.', '...o...', '.oo.oo.', 'orrorro', 'orrorro', '.oo.oo.', '.......'],
  bite: ['...o...', '.oooo..', 'orrro..', 'orro...', 'orrro..', '.orrro.', '..ooo..'],
  axe: ['..ooo..', '.oggho.', 'ogggho.', '.ooohho', '....ohh', '.....oh', '.......'],
  hammer: ['.ooooo.', 'oggggdo', 'oggggdo', '.oohoo.', '..oho..', '..oho..', '..ooo..'],
  spear: ['.....oo', '....ogo', '...ohoo', '..oho..', '.oho...', 'oho....', 'oo.....'],
  zSmall: ['.......', '.......', '.eeee..', '...e...', '..e....', '.eeee..', '.......'],
  zBig: ['eeeeee.', '....e..', '...e...', '..e....', '.e.....', 'eeeeee.', '.......'],
  ask: ['.ooooo.', 'oeedeeo', 'oeedeeo', 'oeeeeeo', 'oeedeeo', '.ooooo.', '..o....'],
  talk: ['.ooooo.', 'oeeeeeo', 'oeeeeeo', 'odedede', 'oeeeeeo', '.ooooo.', '..o....'],
  talkQuiet: ['.ooooo.', 'oeeeeeo', 'oeeeeeo', 'oeeeeeo', 'oeeeeeo', '.ooooo.', '..o....'],
  give: ['..ooo..', '.oyyyo.', '.oyyyo.', '..ooo..', 'o.....o', 'ossssso', '.ooooo.'],
} as const satisfies Readonly<Record<string, PixelGrid>>

export type IconName = keyof typeof ICONS

/** Pixels of a progress bar between its two ends. */
export const BAR_STEPS = 12

/** A progress bar with `filled` of `BAR_STEPS` pixels done. */
export function barGrid(filled: number): PixelGrid {
  const edge = 'o'.repeat(BAR_STEPS + 2)
  const middle = `o${'y'.repeat(filled)}${'d'.repeat(BAR_STEPS - filled)}o`
  return [edge, middle, middle, edge]
}
