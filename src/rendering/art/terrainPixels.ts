/** Ground and what grows or lies on it, painted in code at twice the size it is drawn. */
import type { PixelGrid } from './pixelGrid'
import { Picture, type Layer, type Point } from './shapes'

/** The side of a terrain picture, in art pixels. Drawn at half scale, so it covers one tile. */
export const TERRAIN_SIZE = 32

export const TERRAIN_PALETTE: Readonly<Record<string, string>> = {
  o: '#2e2230',
  // grass
  g: '#84c669', G: '#6fb257', L: '#9bd67c', D: '#579447',
  // pine
  p: '#2f6b45', P: '#43915a', q: '#63b36a', t: '#7a4a35', T: '#a06c46',
  // rock
  r: '#8b9bb4', R: '#5a6988', s: '#b7c4d8', m: '#6d9a55',
  // water and its shore
  w: '#3b8fd9', W: '#3580c6', l: '#8fd0f5', i: '#5aa6e6', F: '#a8dcf7',
  n: '#dcc384', N: '#c2a86a', x: '#8f7a48',
  // bush and flowers
  b: '#3f8a4a', B: '#58a858', c: '#7cc56c', e: '#d9365e', E: '#ff8aa5',
  y: '#ffd23f', f: '#fff4d6',
}

/**
 * A number that looks random but depends only on its arguments, to scatter details.
 *
 * @param x - A column or a counter.
 * @param y - A row or a counter.
 * @param salt - Tells apart different uses.
 * @returns An unsigned 32-bit number.
 */
export function scatter(x: number, y: number, salt: number): number {
  return (Math.imul(x + 11, 73856093) ^ Math.imul(y + 7, 19349663) ^ Math.imul(salt + 3, 83492791)) >>> 0
}

/**
 * Paints short blades of grass over the whole tile.
 *
 * @param picture - The picture to paint on.
 */
function blades(picture: Picture): void {
  picture.part((p) => {
    p.rect('g', [0, 0], [TERRAIN_SIZE - 1, TERRAIN_SIZE - 1])
    for (let i = 0; i < 14; i++) {
      const x = scatter(i, 1, 1) % 30
      const y = 2 + (scatter(i, 2, 1) % 28)
      p.dots(i % 3 === 0 ? 'L' : 'G', [x, y], [x + 1, y - 1])
    }
  }, { outline: false })
}

/**
 * Paints three tufts of long grass.
 *
 * @param picture - The picture to paint on.
 */
function tufts(picture: Picture): void {
  picture.part((p) => {
    for (const [x, y] of [[8, 13], [20, 24], [23, 9]] as const) {
      p.dots('D', [x, y], [x, y - 1], [x - 2, y - 1], [x - 3, y - 2], [x + 2, y - 1], [x + 3, y - 2], [x, y - 3])
      p.dots('L', [x - 1, y - 2], [x + 1, y - 3])
    }
  }, { outline: false })
}

/**
 * Paints three flowers on their stalks.
 *
 * @param picture - The picture to paint on.
 */
function flowers(picture: Picture): void {
  picture.part((p) => {
    for (const [x, y, petal] of [[9, 10, 'f'], [21, 15, 'y'], [13, 24, 'f']] as const) {
      p.dots('D', [x, y + 2], [x, y + 3], [x - 1, y + 3])
      p.oval(petal, [x, y], [2.6, 2.6])
      p.dots(petal === 'y' ? 't' : 'y', [x, y])
    }
  }, { outline: false })
}

export type GrassKind = 'plain' | 'tuft' | 'flower'

const GRASS_DETAILS: Readonly<Record<GrassKind, ((picture: Picture) => void) | null>> = {
  plain: null,
  tuft: tufts,
  flower: flowers,
}

/**
 * Draws a tile of grass.
 *
 * @param kind - What grows on it besides the blades.
 * @returns The picture, with no transparent pixel.
 */
export function grassGrid(kind: GrassKind): PixelGrid {
  const picture = new Picture(TERRAIN_SIZE)
  blades(picture)
  GRASS_DETAILS[kind]?.(picture)
  return picture.grid()
}

/**
 * Paints the shadow an object casts on the ground.
 *
 * @param picture - The picture to paint on.
 * @param centre - The middle of the shadow.
 * @param radius - Its horizontal and vertical radius.
 */
function shadow(picture: Picture, centre: Point, radius: Point): void {
  picture.part((p) => p.oval('D', centre, radius), { outline: false })
}

/**
 * Fills one tier of a pine, lit from the left, with a ragged lower edge.
 *
 * @param p - The layer of the tier.
 * @param top - Its first row.
 * @param bottom - Its last row.
 * @param half - Half its width at the bottom.
 */
function needles(p: Layer, top: number, bottom: number, half: number): void {
  for (let y = top; y <= bottom; y++) {
    const w = Math.max(1, Math.round((half * (y - top + 1)) / (bottom - top + 1)))
    for (let x = 16 - w; x <= 15 + w; x++) {
      if (y === bottom && x % 4 === 1) continue
      let key = 'P'
      if (x > 15 + w * 0.35) key = 'p'
      else if (x < 16 - w * 0.45 && y < bottom - 1) key = 'q'
      p.dots(key, [x, y])
    }
  }
}

/**
 * Draws a pine, to lay over the ground.
 *
 * @returns The picture, transparent around the tree.
 */
export function pineGrid(): PixelGrid {
  const picture = new Picture(TERRAIN_SIZE)
  shadow(picture, [16, 29], [11, 2.5])
  picture.part((p) => {
    p.rect('T', [14, 24], [15, 29])
    p.rect('t', [16, 24], [17, 29])
  })
  for (const [top, bottom, half] of [[12, 26, 12], [6, 19, 10], [1, 12, 7]] as const) {
    picture.part((p) => needles(p, top, bottom, half))
    picture.part((p) => {
      p.dots('p', [13, bottom - 2], [14, bottom - 1], [19, bottom - 3], [11, bottom - 1])
      p.dots('q', [14, top + 4], [13, top + 6], [17, top + 7])
    }, { outline: false })
  }
  return picture.grid()
}

/**
 * Paints one boulder, light on top and dark below.
 *
 * @param picture - The picture to paint on.
 * @param centre - The middle of the boulder.
 * @param radius - Its horizontal and vertical radius.
 */
function boulder(picture: Picture, [cx, cy]: Point, [rx, ry]: Point): void {
  picture.part((p) => {
    p.oval('r', [cx, cy], [rx, ry])
    for (let y = 0; y < TERRAIN_SIZE; y++) {
      for (let x = 0; x < TERRAIN_SIZE; x++) {
        const slope = ((x - cx) / rx) * 0.6 + (y - cy) / ry
        if (p.at(x, y) === '.') continue
        if (slope > 0.45) p.dots('R', [x, y])
        else if (slope < -0.6) p.dots('s', [x, y])
      }
    }
  })
}

/**
 * Draws a heap of rock, to lay over the ground.
 *
 * @returns The picture, transparent around the rock.
 */
export function rockGrid(): PixelGrid {
  const picture = new Picture(TERRAIN_SIZE)
  shadow(picture, [17, 26], [13, 3.5])
  boulder(picture, [14, 18], [10, 9])
  boulder(picture, [23, 22], [6.5, 5.5])
  boulder(picture, [8, 24], [4.5, 3.5])
  picture.part((p) => {
    p.dots('R', [15, 12], [16, 13], [16, 14], [17, 15], [17, 16])
    p.dots('m', [9, 13], [10, 13], [11, 12], [8, 14], [24, 19], [25, 19])
  }, { outline: false })
  return picture.grid()
}

/**
 * Speckles the dome of a bush with leaves, on the pixels it already has.
 *
 * @param p - The layer of the dome.
 */
function leaves(p: Layer): void {
  for (let i = 0; i < 34; i++) {
    const x = 6 + (scatter(i, 5, 2) % 21)
    const y = 11 + (scatter(i, 9, 2) % 16)
    if (p.at(x, y) === '.') continue
    const lit = p.at(x, y) === 'B'
    p.dots(lit ? 'c' : 'B', [x, y], [x + 1, y], [x + 1, y - 1])
    p.dots(lit ? 'b' : 'p', [x, y + 1], [x + 1, y + 1])
  }
}

/**
 * Paints the round dome of a bush with its ragged leafy edge.
 *
 * @param p - The layer of the dome.
 */
function dome(p: Layer): void {
  p.oval('B', [16, 19], [12, 9])
  for (let a = 0; a < 18; a++) {
    const turn = (a / 18) * Math.PI * 2
    p.oval('B', [Math.round(16 + Math.cos(turn) * 11), Math.round(19 + Math.sin(turn) * 8)], [2.6, 2.6])
  }
  for (let y = 0; y < TERRAIN_SIZE; y++) {
    for (let x = 0; x < TERRAIN_SIZE; x++) {
      if (p.at(x, y) === 'B' && ((x - 16) / 14) * 0.6 + (y - 19) / 11 > 0.4) p.dots('b', [x, y])
    }
  }
  leaves(p)
}

/**
 * Draws a bush, to lay over the ground.
 *
 * @param berries - Whether it still has food.
 * @returns The picture, transparent around the bush.
 */
export function bushGrid(berries: boolean): PixelGrid {
  const picture = new Picture(TERRAIN_SIZE)
  shadow(picture, [16, 28], [13, 3])
  picture.part(dome)
  if (!berries) return picture.grid()
  for (const [x, y] of [[8, 17], [20, 12], [23, 20], [13, 23], [15, 14]] as const) {
    picture.part((p) => {
      p.dots('e', [x, y], [x + 1, y], [x - 1, y + 1], [x, y + 1], [x + 1, y + 1], [x + 2, y + 1], [x, y + 2], [x + 1, y + 2])
    })
    picture.part((p) => p.dots('E', [x, y], [x, y + 1]), { outline: false })
  }
  return picture.grid()
}
