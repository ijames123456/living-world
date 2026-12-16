/**
 * Pixel art drawn in code, for what the Tiny Town pack lacks (D-072).
 * A grid is a list of rows; each character is a key of the palette, `.` is transparent.
 */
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

const mirror = (grid: PixelGrid): PixelGrid => grid.map((row) => [...row].reverse().join(''))

/** The body rows of each facing. */
const BODIES: Readonly<Record<Facing, PixelGrid>> = {
  down: FRONT,
  up: BACK,
  right: SIDE,
  left: mirror(SIDE),
}

export const WALK_FRAMES = LEGS.length

export function humanGrid(facing: Facing, step: number): PixelGrid {
  return [...BODIES[facing], ...LEGS[step]!]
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

/** The `inside/capacity` label of a shelter (D-079): light digits on a dark plate. */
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

const REACH: Readonly<Record<Facing, PixelGrid>> = {
  down: overlay(humanGrid('down', 0), ARMS_UP),
  up: overlay(humanGrid('up', 0), ARMS_UP),
  right: overlay(humanGrid('right', 0), ARM_OUT),
  left: mirror(overlay(humanGrid('right', 0), ARM_OUT)),
}

export function poseGrid(facing: Facing, pose: Pose): PixelGrid {
  if (pose === 'reach') return REACH[facing]
  // Bent: the body one pixel lower on shorter legs; the feet stay where they stand.
  const [, shin, foot, gap] = LEGS[0]!
  return ['................', ...BODIES[facing], shin!, foot!, gap!]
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
  heart: ['.oo.oo.', 'orrorro', 'orrrrro', 'orrrrro', '.orrro.', '..oro..', '...o...'],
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
