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

/**
 * Draws the two stepping pictures of an animal by replacing rows 12 to 14.
 *
 * @param stand - The standing picture.
 * @param legs - The three leg rows of each step.
 * @returns One picture per step.
 */
const stepping = (stand: PixelGrid, ...legs: readonly (readonly string[])[]): PixelGrid[] =>
  legs.map(([top, shin, foot]) => overlay(stand, { 12: top!, 13: shin!, 14: foot! }))

/** Legs spread, then gathered. */
export const DEER_STEPS: readonly PixelGrid[] = stepping(
  DEER,
  ['.oyo....oyooyo..', 'oyo.....oyo.oyo.', 'ooo.....ooo.ooo.'],
  ['..oyo...oyoyo...', '..oyo....oyo....', '..ooo....ooo....'],
)

export const WOLF_STEPS: readonly PixelGrid[] = stepping(
  WOLF,
  ['..okok...okok...', '.ok..ok..ok.ok..', '.oo..oo..oo.oo..'],
  ['..okko...okko...', '...oko....oko...', '...ooo....ooo...'],
)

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

/** Standing legs; also used by the poses. */
const STAND_LEGS: PixelGrid = [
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
const bodiesOf = (sex?: Sex) => (sex === 'female' ? FEMALE_BODIES : BODIES)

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
function dressed(grid: PixelGrid, facing: Facing, sex: Sex | undefined, drop: number): PixelGrid {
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
function shrunk(grid: PixelGrid, child: boolean, drop: number): PixelGrid {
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

/**
 * The `inside/capacity` label of a shelter (D-080): light digits on a dark plate.
 *
 * @param inside - How many are in the shelter.
 * @param capacity - How many it holds.
 * @returns The pixel grid of the label.
 */
export function countGrid(inside: number, capacity: number): PixelGrid {
  const glyphs = [...`${inside}/${capacity}`].map((key) => GLYPHS[key]!)
  const rows = Array.from({ length: 5 }, (_, y) => `o${glyphs.map((glyph) => glyph[y]!.replaceAll('.', 'o')).join('o')}o`)
  const edge = 'o'.repeat(rows[0]!.length)
  return [edge, ...rows, edge]
}

/**
 * Body poses of a human at work, beside the walk frames. `bend` and `scoop` are bent over, the
 * second with the hands at work; `raise` and `strike` are a blow; `wave` is a gesture.
 */
export const POSES = ['bend', 'scoop', 'raise', 'strike', 'wave'] as const
export type Pose = (typeof POSES)[number]

/**
 * `patch` laid over `grid`: a space keeps the pixel under it.
 *
 * @param grid - The pixel grid underneath.
 * @param patch - The rows to lay over it, by row index.
 * @returns A new grid with the patch applied.
 */
function overlay(grid: PixelGrid, patch: Readonly<Record<number, string>>): PixelGrid {
  return grid.map((row, y) => {
    const over = patch[y]
    return over ? [...row].map((key, x) => (over[x] === ' ' ? key : over[x]!)).join('') : row
  })
}

/** Rows of pixels a pose lays over the body. */
type Patch = Readonly<Record<number, string>>

/** The arms of a pose seen from the front, from the back and from the side, facing right. */
interface Arms {
  readonly down: Patch
  readonly up: Patch
  readonly right: Patch
}

/** Both hands raised beside the head, seen from the front or the back. */
const ARMS_UP: Patch = {
  5: '  os        so  ',
  6: '  os        so  ',
  7: '  oso      oso  ',
  8: '   o        o   ',
  9: '  ..        ..  ',
  10: '  ..        ..  ',
}

/** One hand raised beside the head. */
const HAND_UP: Patch = {
  5: '            so  ',
  6: '            so  ',
  7: '           oso  ',
  8: '            o   ',
  9: '            ..  ',
  10: '            ..  ',
}

/** A child has no rows 9 and 10 (rows 10 and 11 when bent), so each pose also differs outside them. */
const ARMS: Readonly<Record<Pose, Arms>> = {
  bend: { down: {}, up: {}, right: {} },
  scoop: {
    down: { 12: '    osso  osso  ', 13: '     oo    oo   ' },
    up: { 9: '  os        so  ', 12: '  oo        oo  ' },
    right: { 11: '           oo   ', 12: '           sso  ', 13: '           oo   ' },
  },
  raise: {
    down: ARMS_UP,
    up: ARMS_UP,
    right: { 5: ' oo             ', 6: ' os             ', 7: '  so            ', 8: '   oso          ' },
  },
  strike: {
    down: { 9: '  ..        ..  ', 10: '  ..        ..  ', 11: '     osssso     ', 12: '      oooo      ' },
    up: { 8: '  os        so  ', 9: '  oo        oo  ', 10: '  ..        ..  ' },
    right: { 8: '         oo     ', 9: '         oso    ', 10: '          oso   ', 11: '           sso  ', 12: '           oo   ' },
  },
  wave: {
    down: HAND_UP,
    up: HAND_UP,
    right: { 5: '             so ', 6: '             so ', 7: '            so  ', 8: '          oso   ' },
  },
}

/** The inner lock of long hair, put back where the raised arms cross it. */
const LOCK_INNER = '    h      h    '
const HAIR_BESIDE_ARMS = { 5: LOCK_INNER, 6: LOCK_INNER, 7: LOCK_INNER, 8: LOCK_INNER }

/** The poses whose arms pass in front of long hair. */
const ARMS_BY_HEAD: ReadonlySet<Pose> = new Set(['raise', 'wave'])

/**
 * Builds the body of a bent human: one pixel lower on shorter legs; the feet stay where they stand.
 *
 * @param facing - The way the human faces.
 * @param sex - The sex, which picks body, hair and dress.
 * @returns The pixel grid, adult sized.
 */
function bentGrid(facing: Facing, sex?: Sex): PixelGrid {
  const [, shin, foot, gap] = STAND_LEGS
  return dressed(['................', ...bodiesOf(sex)[facing], shin!, foot!, gap!], facing, sex, 1)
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
  if (facing === 'left') return mirror(poseGrid('right', pose, sex, child))
  const bent = pose === 'bend' || pose === 'scoop'
  const body = bent ? bentGrid(facing, sex) : humanGrid(facing, 0, sex)
  const posed = overlay(body, ARMS[pose][facing])
  const haired = sex === 'female' && facing !== 'right' && ARMS_BY_HEAD.has(pose)
  return shrunk(haired ? overlay(posed, HAIR_BESIDE_ARMS) : posed, child, bent ? 1 : 0)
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

/**
 * A progress bar with `filled` of `BAR_STEPS` pixels done.
 *
 * @param filled - The number of pixels done.
 * @returns The pixel grid of the bar.
 */
export function barGrid(filled: number): PixelGrid {
  const edge = 'o'.repeat(BAR_STEPS + 2)
  const middle = `o${'y'.repeat(filled)}${'d'.repeat(BAR_STEPS - filled)}o`
  return [edge, middle, middle, edge]
}
