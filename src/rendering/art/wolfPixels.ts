/**
 * The wolf, seen from the side and facing right: standing, walking, watching, sniffing, pouncing and asleep.
 */
import { ANIMAL_SIZE, STILL, leg } from './animalLegs'
import type { PixelGrid } from './pixelGrid'
import { Picture } from './shapes'

/**
 * Paints the two legs on the far side.
 *
 * @param picture - The picture to paint on.
 * @param frame - The stride frame, or -1 standing.
 */
function farLegs(picture: Picture, frame: number): void {
  leg(picture, { hip: [10, 20], knee: [8, 25], foot: [10, 29] }, { frame, phase: 2 }, ['K', 'K'])
  leg(picture, { hip: [18, 20], knee: [18, 25], foot: [18, 29] }, { frame, phase: 0 }, ['K', 'K'])
}

/**
 * Paints the two legs on the near side.
 *
 * @param picture - The picture to paint on.
 * @param frame - The stride frame, or -1 standing.
 */
function nearLegs(picture: Picture, frame: number): void {
  leg(picture, { hip: [7, 21], knee: [4, 25], foot: [6, 30] }, { frame, phase: 0 }, ['k', 'j'])
  leg(picture, { hip: [20, 21], knee: [21, 26], foot: [22, 30] }, { frame, phase: 2 }, ['k', 'j'])
}

/**
 * Paints the bushy tail of a wolf, hanging behind it.
 *
 * @param picture - The picture to paint on.
 */
function tail(picture: Picture): void {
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
function stalkingBody(picture: Picture): void {
  picture.part((p) => {
    p.poly('k', [6, 16], [10, 14], [14, 15], [18, 12], [22, 11], [23, 7], [25, 10], [27, 10], [29, 8], [29, 12], [31, 14], [32, 16], [31, 17], [27, 18], [24, 19], [22, 22], [19, 23], [14, 20], [10, 22], [6, 20])
    p.poly('K', [6, 16], [10, 14], [14, 15], [18, 12], [22, 11], [20, 15], [14, 18], [9, 17])
    p.poly('u', [24, 17], [31, 16], [31, 17], [27, 18], [24, 19], [22, 22], [19, 23], [19, 20], [22, 18])
  })
}

/**
 * Draws a wolf standing or walking, head low as if stalking.
 *
 * @param frame - The stride frame, or -1 standing.
 * @returns The picture.
 */
export function wolf(frame: number): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, frame)
  tail(picture)
  stalkingBody(picture)
  nearLegs(picture, frame)
  picture.part((p) => {
    p.dots('j', [23, 9], [28, 10])
    p.dots('r', [26, 13], [27, 13])
    p.dots('o', [31, 14], [31, 15], [30, 14], [25, 12], [26, 12], [27, 12])
    p.dots('f', [28, 17], [30, 17])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws a wolf with its head up, scanning.
 *
 * @returns The picture.
 */
export function alertWolf(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, -1)
  tail(picture)
  picture.part((p) => {
    p.poly('k', [6, 16], [10, 14], [15, 15], [20, 11], [22, 7], [22, 2], [25, 5], [26, 5], [28, 2], [28, 6], [31, 8], [32, 10], [31, 11], [27, 12], [25, 17], [22, 22], [19, 23], [14, 20], [10, 22], [6, 20])
    p.poly('K', [6, 16], [10, 14], [15, 15], [20, 11], [22, 7], [21, 13], [14, 18], [9, 17])
    p.poly('u', [25, 11], [31, 10], [31, 11], [27, 12], [25, 17], [22, 22], [19, 23], [19, 20], [23, 16])
  })
  nearLegs(picture, -1)
  picture.part((p) => {
    p.dots('j', [23, 5], [27, 5])
    p.dots('r', [26, 7], [27, 7])
    p.dots('o', [31, 9], [31, 10], [26, 10], [27, 10], [28, 10])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws a wolf with its nose to the ground, following a scent.
 *
 * @returns The picture.
 */
export function sniffingWolf(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, -1)
  tail(picture)
  picture.part((p) => {
    p.poly('k', [6, 16], [10, 14], [14, 15], [20, 15], [23, 17], [26, 18], [28, 19], [29, 22], [31, 26], [31, 29], [28, 29], [24, 26], [22, 24], [19, 23], [14, 20], [10, 22], [6, 20])
    p.poly('K', [6, 16], [10, 14], [14, 15], [20, 15], [23, 17], [19, 18], [14, 18], [9, 17])
    p.poly('u', [27, 28], [31, 28], [31, 29], [28, 29], [24, 26], [20, 23], [22, 22], [25, 25])
  })
  picture.part((p) => p.poly('k', [23, 19], [20, 14], [22, 14], [26, 18]))
  nearLegs(picture, -1)
  picture.part((p) => {
    p.dots('r', [27, 23], [28, 24])
    p.dots('o', [31, 28], [31, 29], [30, 29])
    p.dots('j', [21, 15], [28, 21])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws a wolf gathering itself before the jump.
 *
 * @returns The picture.
 */
export function crouchingWolf(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  leg(picture, { hip: [10, 23], knee: [13, 26], foot: [10, 29] }, STILL, ['K', 'K'])
  leg(picture, { hip: [18, 23], knee: [20, 26], foot: [20, 29] }, STILL, ['K', 'K'])
  picture.part((p) => p.poly('k', [7, 18], [3, 17], [0, 19], [0, 22], [3, 21], [8, 22]))
  picture.part((p) => {
    p.poly('k', [6, 19], [10, 17], [14, 18], [18, 16], [22, 16], [23, 12], [25, 15], [27, 15], [29, 13], [29, 17], [31, 19], [32, 21], [31, 22], [27, 23], [24, 24], [22, 26], [18, 26], [14, 24], [10, 26], [6, 24])
    p.poly('K', [6, 19], [10, 17], [14, 18], [18, 16], [22, 16], [20, 19], [14, 21], [9, 20])
    p.poly('u', [24, 22], [31, 21], [31, 22], [27, 23], [24, 24], [22, 26], [19, 26], [20, 24])
  })
  leg(picture, { hip: [7, 24], knee: [11, 27], foot: [6, 30] }, STILL, ['k', 'j'])
  leg(picture, { hip: [21, 24], knee: [23, 27], foot: [24, 30] }, STILL, ['k', 'j'])
  picture.part((p) => {
    p.dots('r', [26, 18], [27, 18])
    p.dots('o', [31, 19], [31, 20], [30, 19], [26, 21], [27, 21], [28, 21])
    p.dots('f', [28, 22], [30, 22])
  }, { outline: false })
  return picture.grid()
}

/**
 * Paints the outstretched tail, body and open jaws of a leaping wolf.
 *
 * @param picture - The picture to paint on.
 */
function leapingBody(picture: Picture): void {
  picture.part((p) => p.poly('k', [7, 19], [3, 18], [0, 14], [1, 12], [4, 15], [9, 16]))
  picture.part((p) => {
    p.poly('k', [6, 20], [9, 17], [14, 14], [18, 9], [21, 8], [21, 3], [24, 6], [25, 6], [27, 3], [27, 7], [31, 8], [32, 10], [28, 11], [31, 14], [30, 15], [26, 14], [24, 17], [20, 20], [16, 20], [11, 24], [8, 24])
    p.poly('K', [6, 20], [9, 17], [14, 14], [18, 9], [21, 8], [19, 12], [14, 18], [9, 20])
    p.poly('u', [24, 13], [30, 14], [30, 15], [26, 14], [24, 17], [20, 20], [16, 20], [19, 18], [22, 15])
    p.poly('o', [27, 11], [32, 10], [31, 13], [27, 12])
  })
}

/**
 * Draws a wolf in the air, forelegs out and jaws open.
 *
 * @returns The picture.
 */
export function leapingWolf(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  leg(picture, { hip: [9, 21], knee: [6, 24], foot: [2, 28] }, STILL, ['K', 'K'])
  leg(picture, { hip: [19, 17], knee: [23, 20], foot: [27, 21] }, STILL, ['K', 'K'])
  leapingBody(picture)
  leg(picture, { hip: [8, 22], knee: [4, 24], foot: [1, 30] }, STILL, ['k', 'j'])
  leg(picture, { hip: [21, 18], knee: [25, 22], foot: [29, 23] }, STILL, ['k', 'j'])
  picture.part((p) => {
    p.dots('j', [22, 6], [26, 6])
    p.dots('r', [25, 8], [26, 8])
    p.dots('f', [28, 11], [30, 11], [29, 13])
    p.dots('o', [31, 9])
  }, { outline: false })
  return picture.grid()
}

/**
 * Draws a wolf asleep, curled into a ball with its nose under its tail.
 *
 * @returns The picture.
 */
export function sleepingWolf(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  picture.part((p) => {
    p.poly('k', [3, 25], [5, 19], [10, 15], [18, 15], [24, 18], [27, 23], [26, 28], [20, 30], [8, 30], [4, 28])
    p.poly('K', [3, 25], [5, 19], [10, 15], [18, 15], [24, 18], [18, 18], [10, 19], [6, 23])
  })
  picture.part((p) => p.poly('k', [25, 24], [24, 20], [20, 19], [18, 15], [17, 20], [13, 22], [12, 26], [18, 27], [23, 27]))
  picture.part((p) => {
    p.poly('u', [12, 26], [18, 26], [18, 27], [14, 27])
    p.dots('j', [19, 18])
    p.dots('o', [16, 23], [17, 23], [18, 23], [12, 25], [12, 26])
  }, { outline: false })
  picture.part((p) => {
    p.poly('k', [4, 24], [8, 27], [16, 27], [21, 25], [20, 29], [12, 31], [6, 30])
    p.poly('u', [17, 27], [21, 25], [20, 29], [16, 29])
  })
  return picture.grid()
}
