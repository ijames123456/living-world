/**
 * The deer, seen from the side and facing right: standing, walking, grazing, looking out and asleep.
 */
import { ANIMAL_SIZE, leg } from './animalLegs'
import type { PixelGrid } from './pixelGrid'
import { Picture, type Point } from './shapes'

/**
 * Paints the two legs on the far side.
 *
 * @param picture - The picture to paint on.
 * @param frame - The stride frame, or -1 standing.
 */
function farLegs(picture: Picture, frame: number): void {
  leg(picture, { hip: [10, 19], knee: [8, 24], foot: [10, 29] }, { frame, phase: 2 }, ['Y', 't'])
  leg(picture, { hip: [18, 19], knee: [18, 24], foot: [18, 29] }, { frame, phase: 0 }, ['Y', 't'])
}

/**
 * Paints the two legs on the near side.
 *
 * @param picture - The picture to paint on.
 * @param frame - The stride frame, or -1 standing.
 */
function nearLegs(picture: Picture, frame: number): void {
  leg(picture, { hip: [7, 20], knee: [4, 25], foot: [6, 30] }, { frame, phase: 0 }, ['y', 't'])
  leg(picture, { hip: [21, 20], knee: [21, 25], foot: [22, 30] }, { frame, phase: 2 }, ['y', 't'])
}

/**
 * Paints the body as one silhouette with whatever neck it is given, then the pale patches.
 *
 * @param picture - The picture to paint on.
 * @param neck - The outline of neck and head, from the withers round to the chest.
 */
function trunk(picture: Picture, neck: readonly Point[]): void {
  picture.part((p) => {
    p.poly('y', [3, 14], [8, 13], [17, 14], ...neck, [23, 19], [20, 22], [13, 20], [9, 22], [4, 20])
    p.poly('f', [3, 14], [6, 14], [7, 19], [4, 19])
    p.poly('f', [9, 20], [13, 19], [20, 21], [19, 22], [10, 22])
    p.poly('h', [8, 14], [16, 14], [15, 15], [9, 15])
  })
}

/**
 * Paints the ear, antlers, eye and nose of a deer with its head up.
 *
 * @param picture - The picture to paint on.
 */
function uprightHead(picture: Picture): void {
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
 * Draws a deer standing or walking.
 *
 * @param frame - The stride frame, or -1 standing.
 * @returns The picture.
 */
export function deer(frame: number): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, frame)
  trunk(picture, [[21, 8], [24, 6], [27, 8], [31, 11], [31, 13], [26, 13], [24, 14]])
  picture.part(
    (p) => p.poly('f', [23, 14], [27, 12], [31, 12], [31, 13], [26, 13], [23, 18], [22, 19]),
    { outline: false },
  )
  nearLegs(picture, frame)
  uprightHead(picture)
  return picture.grid()
}

/**
 * Paints the ear, antlers, eye and nose of a deer with its head at the grass.
 *
 * @param picture - The picture to paint on.
 * @param d - How far the head is dipped, in art pixels.
 */
function grazingHead(picture: Picture, d: number): void {
  picture.part((p) => p.poly('y', [25, 22 + d], [20, 20 + d], [21, 19 + d], [26, 21 + d]))
  picture.part((p) => {
    p.dots('f', [23, 20 + d], [23, 21 + d])
    p.stroke('t', 1, [26, 21 + d], [24, 18 + d], [20, 16 + d])
    p.stroke('t', 1, [24, 18 + d], [25, 15 + d])
    p.stroke('t', 1, [28, 22 + d], [30, 19 + d], [30, 15 + d])
    p.stroke('t', 1, [30, 19 + d], [31, 18 + d])
    p.dots('o', [27, 24 + d], [28, 25 + d], [30, 29 + d], [31, 28 + d], [31, 29 + d])
    p.dots('f', [29, 27 + d], [28, 27 + d])
  }, { outline: false })
}

/**
 * Draws a deer grazing.
 *
 * @param chew - 0 or 1: the head dips by that much.
 * @returns The picture.
 */
export function grazingDeer(chew: number): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, -1)
  trunk(picture, [[22, 15], [26, 19], [28, 22 + chew], [31, 26 + chew], [31, 29 + chew], [28, 29 + chew], [25, 26 + chew], [21, 21]])
  nearLegs(picture, -1)
  grazingHead(picture, chew)
  return picture.grid()
}

/**
 * Draws a deer with its head held high, looking ahead.
 *
 * @returns The picture.
 */
export function alertDeer(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, -1)
  trunk(picture, [[20, 7], [23, 4], [26, 5], [31, 8], [31, 10], [26, 10], [24, 12]])
  picture.part((p) => p.poly('f', [23, 11], [26, 9], [31, 9], [31, 10], [26, 10], [23, 16]), { outline: false })
  nearLegs(picture, -1)
  picture.part((p) => p.poly('y', [22, 7], [17, 3], [18, 2], [23, 5]))
  picture.part((p) => {
    p.dots('f', [20, 4], [21, 5])
    p.stroke('t', 1, [23, 4], [22, 1], [19, 0])
    p.stroke('t', 1, [26, 5], [27, 2], [30, 1], [31, 0])
    p.stroke('t', 1, [27, 2], [26, 0])
    p.dots('o', [25, 7], [26, 7], [31, 8], [31, 9], [30, 8])
  }, { outline: false })
  return picture.grid()
}

/**
 * Paints the head of a deer turned back over its shoulder.
 *
 * @param picture - The picture to paint on.
 */
function turnedHead(picture: Picture): void {
  picture.part((p) => p.poly('y', [21, 5], [19, 8], [13, 11], [13, 13], [17, 13], [22, 11], [24, 8]))
  picture.part((p) => {
    p.poly('f', [14, 12], [17, 11], [21, 11], [18, 13], [14, 13])
    p.dots('o', [18, 8], [19, 8], [13, 11], [13, 12], [14, 11])
  }, { outline: false })
  picture.part((p) => p.poly('y', [23, 7], [28, 4], [29, 5], [25, 9]))
  picture.part((p) => {
    p.dots('f', [26, 6], [25, 7])
    p.stroke('t', 1, [22, 5], [23, 2], [26, 1], [27, 0])
    p.stroke('t', 1, [19, 6], [18, 3], [15, 2], [14, 0])
    p.stroke('t', 1, [18, 3], [19, 1])
  }, { outline: false })
}

/**
 * Draws a deer looking back.
 *
 * @returns The picture.
 */
export function lookingBackDeer(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  farLegs(picture, -1)
  trunk(picture, [[19, 8], [21, 5], [25, 6], [26, 10], [25, 15]])
  nearLegs(picture, -1)
  turnedHead(picture)
  return picture.grid()
}

/**
 * Paints the neck turned back and the head of a sleeping deer lying on its flank.
 *
 * @param picture - The picture to paint on.
 */
function tuckedHead(picture: Picture): void {
  picture.part((p) => p.poly('y', [23, 22], [22, 17], [18, 15], [13, 18], [10, 23], [11, 26], [15, 25], [18, 21], [20, 24]))
  picture.part((p) => {
    p.poly('f', [10, 23], [13, 24], [13, 26], [11, 26])
    p.dots('o', [14, 21], [15, 21], [16, 21], [10, 24], [10, 25])
  }, { outline: false })
  picture.part((p) => p.poly('y', [19, 16], [24, 12], [25, 13], [21, 18]))
  picture.part((p) => {
    p.dots('f', [22, 15])
    p.stroke('t', 1, [18, 15], [19, 11], [22, 10], [23, 8])
    p.stroke('t', 1, [15, 17], [13, 13], [10, 12], [9, 10])
    p.stroke('t', 1, [13, 13], [14, 11])
  }, { outline: false })
}

/**
 * Draws a deer asleep: legs folded under it, the head turned back onto the flank.
 *
 * @returns The picture.
 */
export function sleepingDeer(): PixelGrid {
  const picture = new Picture(ANIMAL_SIZE)
  picture.part((p) => {
    p.poly('y', [3, 23], [6, 19], [12, 17], [20, 18], [25, 21], [27, 25], [25, 29], [8, 30], [3, 28])
    p.poly('f', [3, 23], [6, 21], [6, 26], [3, 27])
    p.poly('h', [10, 18], [18, 18], [17, 19], [11, 19])
  })
  picture.part((p) => {
    p.ribbon('y', 2, [20, 28], [28, 29])
    p.ribbon('t', 2, [28, 29], [30, 29])
  })
  picture.part((p) => p.ribbon('y', 2, [8, 29], [16, 30]))
  tuckedHead(picture)
  return picture.grid()
}
