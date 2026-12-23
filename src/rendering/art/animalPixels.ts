/**
 * Deer and wolves, true to life and seen from the side, facing right. Painted part by part in code;
 * the renderer mirrors them to face left.
 */
import type { PixelGrid } from './pixelGrid'
import { Picture, type Point } from './shapes'

/** The side of an animal picture, in art pixels. Drawn at half scale, so an animal covers one tile. */
export const ANIMAL_SIZE = 32

/** Frames of one stride. */
const STRIDE = 4

export const ANIMAL_PALETTE: Readonly<Record<string, string>> = {
  o: '#2e2230',
  y: '#ffd23f',
  Y: '#e0a82a',
  h: '#ffe588',
  f: '#fff4d6',
  t: '#7a4a35',
  k: '#565b6e',
  K: '#3d4153',
  j: '#7b8196',
  u: '#b9bdca',
  r: '#ff5a4a',
}

/** `[forward, lift]` of a foot in each frame of a stride. */
const SWING: readonly Point[] = [[3, 0], [0, 0], [-3, 0], [0, 2]]

/** The joints of one leg when standing. */
interface Bones {
  readonly hip: Point
  readonly knee: Point
  readonly foot: Point
}

/** Where a leg is in the stride: `frame` -1 stands, `phase` sets the legs apart. */
interface Gait {
  readonly frame: number
  readonly phase: number
}

/** Coat and hoof palette keys of a leg. */
type LegColours = readonly [coat: string, hoof: string]

/**
 * Paints one jointed leg; the knee follows the foot half way.
 *
 * @param picture - The picture to paint on.
 * @param bones - The joints when standing.
 * @param gait - The frame and the phase of this leg.
 * @param colours - The coat and the hoof.
 */
function leg(picture: Picture, { hip, knee, foot }: Bones, { frame, phase }: Gait, [coat, hoof]: LegColours): void {
  const [forward, lift] = frame < 0 ? [0, 0] : SWING[(frame + phase) % STRIDE]!
  const sole: Point = [foot[0] + forward, foot[1] - lift]
  const bend: Point = [knee[0] + Math.round(forward / 2), knee[1] - (lift ? 1 : 0)]
  picture.part((p) => {
    p.ribbon(coat, 3, [hip[0] - 1, hip[1] - 2], [hip[0] - 1, hip[1]])
    p.ribbon(coat, 2, hip, bend, sole)
    p.ribbon(hoof, 2, [sole[0], sole[1] - 1], sole)
  })
}

/**
 * Paints the neck, head and body of a deer as one silhouette, with its pale patches.
 *
 * @param picture - The picture to paint on.
 */
function deerBody(picture: Picture): void {
  picture.part((p) => {
    p.poly('y', [3, 14], [8, 13], [17, 14], [21, 8], [24, 6], [27, 8], [31, 11], [31, 13], [26, 13], [24, 14], [23, 19], [20, 22], [13, 20], [9, 22], [4, 20])
    p.poly('f', [3, 14], [6, 14], [7, 19], [4, 19])
    p.poly('f', [9, 20], [13, 19], [20, 21], [19, 22], [10, 22])
    p.poly('h', [8, 14], [16, 14], [15, 15], [9, 15])
    p.poly('f', [23, 14], [27, 12], [31, 12], [31, 13], [26, 13], [23, 18], [22, 19])
  })
}

/**
 * Paints the ear, antlers, eye and nose of a deer.
 *
 * @param picture - The picture to paint on.
 */
function deerHead(picture: Picture): void {
  picture.part((p) => p.poly('y', [22, 9], [17, 6], [18, 5], [23, 7]))
  picture.part((p) => {
    p.dots('f', [20, 7], [21, 7])
    p.stroke('t', 1, [23, 6], [22, 3], [19, 2], [18, 0])
    p.stroke('t', 1, [22, 3], [23, 0])
    p.stroke('t', 1, [26, 7], [27, 4], [30, 3], [31, 1])
    p.stroke('t', 1, [27, 4], [26, 1])
    p.dots('o', [25, 9], [26, 9], [31, 11], [31, 12], [30, 11])
  }, { outline: false })
}

/**
 * Draws a deer.
 *
 * @param frame - The stride frame, or -1 standing.
 * @returns The picture.
 */
function deer(frame: number): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  leg(picture, { hip: [10, 19], knee: [8, 24], foot: [10, 29] }, { frame, phase: 2 }, ['Y', 't'])
  leg(picture, { hip: [18, 19], knee: [18, 24], foot: [18, 29] }, { frame, phase: 0 }, ['Y', 't'])
  deerBody(picture)
  leg(picture, { hip: [7, 20], knee: [4, 25], foot: [6, 30] }, { frame, phase: 0 }, ['y', 't'])
  leg(picture, { hip: [21, 20], knee: [21, 25], foot: [22, 30] }, { frame, phase: 2 }, ['y', 't'])
  deerHead(picture)
  return picture.grid()
}

/**
 * Paints the bushy tail of a wolf, hanging behind it.
 *
 * @param picture - The picture to paint on.
 */
function wolfTail(picture: Picture): void {
  picture.part((p) => {
    p.poly('k', [8, 15], [4, 16], [1, 20], [0, 26], [2, 27], [6, 23], [9, 19])
    p.poly('K', [0, 23], [3, 23], [2, 27], [0, 26])
  })
}

/**
 * Paints the lowered head and the body of a wolf as one silhouette, dark back and pale belly.
 *
 * @param picture - The picture to paint on.
 */
function wolfBody(picture: Picture): void {
  picture.part((p) => {
    p.poly('k', [6, 16], [10, 14], [14, 15], [18, 12], [22, 11], [23, 7], [25, 10], [27, 10], [29, 8], [29, 12], [31, 14], [32, 16], [31, 17], [27, 18], [24, 19], [22, 22], [19, 23], [14, 20], [10, 22], [6, 20])
    p.poly('K', [6, 16], [10, 14], [14, 15], [18, 12], [22, 11], [20, 15], [14, 18], [9, 17])
    p.poly('u', [24, 17], [31, 16], [31, 17], [27, 18], [24, 19], [22, 22], [19, 23], [19, 20], [22, 18])
  })
}

/**
 * Draws a wolf, head low as if stalking.
 *
 * @param frame - The stride frame, or -1 standing.
 * @returns The picture.
 */
function wolf(frame: number): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  leg(picture, { hip: [10, 20], knee: [8, 25], foot: [10, 29] }, { frame, phase: 2 }, ['K', 'K'])
  leg(picture, { hip: [18, 20], knee: [18, 25], foot: [18, 29] }, { frame, phase: 0 }, ['K', 'K'])
  wolfTail(picture)
  wolfBody(picture)
  leg(picture, { hip: [7, 21], knee: [4, 25], foot: [6, 30] }, { frame, phase: 0 }, ['k', 'j'])
  leg(picture, { hip: [20, 21], knee: [21, 26], foot: [22, 30] }, { frame, phase: 2 }, ['k', 'j'])
  picture.part((p) => {
    p.dots('j', [23, 9], [28, 10])
    p.dots('r', [26, 13], [27, 13])
    p.dots('o', [31, 14], [31, 15], [30, 14], [25, 12], [26, 12], [27, 12])
    p.dots('f', [28, 17], [30, 17])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws all the pictures of one animal.
 *
 * @param draw - Draws the animal in a stride frame.
 * @returns The standing picture, then the frames of a stride.
 */
const framesOf = (draw: (frame: number) => PixelGrid): PixelGrid[] =>
  Array.from({ length: STRIDE + 1 }, (_, i) => draw(i - 1))

export type AnimalKind = 'deer' | 'wolf'

/** Every picture of each animal: standing, then walking. */
export const ANIMAL_FRAMES: Readonly<Record<AnimalKind, readonly PixelGrid[]>> = {
  deer: framesOf(deer),
  wolf: framesOf(wolf),
}
