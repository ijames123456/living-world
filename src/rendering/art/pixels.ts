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

/** The `inside/capacity` label of a shelter (D-077): light digits on a dark plate. */
export function countGrid(inside: number, capacity: number): PixelGrid {
  const glyphs = [...`${inside}/${capacity}`].map((key) => GLYPHS[key]!)
  const rows = Array.from({ length: 5 }, (_, y) => `o${glyphs.map((glyph) => glyph[y]!.replaceAll('.', 'o')).join('o')}o`)
  const edge = 'o'.repeat(rows[0]!.length)
  return [edge, ...rows, edge]
}
