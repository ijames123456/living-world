/**
 * Hair styles and colours of humans. Everyone wears the same hide, so hair tells them apart.
 * Rendering only: the look comes from the id, so a human keeps it after a load.
 * Grids use `h` (hair) and `H` (light on hair); the colour is chosen when they are painted.
 */
import type { Sex } from '../../simulation/engine/types'
import type { Layer, Picture } from './shapes'

export type HairStyle = 'short' | 'long' | 'knot' | 'ponytail' | 'braids'

export const HAIR_STYLES: Readonly<Record<Sex, readonly HairStyle[]>> = {
  male: ['short', 'long', 'knot'],
  female: ['long', 'ponytail', 'braids'],
}

export type HairColour = 'brown' | 'black' | 'auburn'

/** The palette entries `h` and `H` of each hair colour. */
export const HAIR_COLOURS: Readonly<Record<HairColour, Readonly<{ h: string; H: string }>>> = {
  brown: { h: '#4a2c20', H: '#6e4630' },
  black: { h: '#1f1a1c', H: '#3a3236' },
  auburn: { h: '#a85a28', H: '#cc7c3c' },
}

const COLOUR_NAMES: readonly HairColour[] = ['brown', 'black', 'auburn']

/** What tells one human from another in the picture. */
export interface Look {
  readonly style: HairStyle
  readonly colour: HairColour
}

/**
 * Picks the hair of a human from its id (FNV-1a), the same every time.
 *
 * @param id - The human id.
 * @param sex - The sex, which picks the styles to choose from; no sex is drawn as male.
 * @returns The style and colour.
 */
export function lookOf(id: string, sex: Sex = 'male'): Look {
  let hash = 0x811c9dc5
  for (const char of id) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0
  const styles = HAIR_STYLES[sex]
  return {
    style: styles[(hash >>> 8) % styles.length]!,
    colour: COLOUR_NAMES[(hash >>> 16) % COLOUR_NAMES.length]!,
  }
}

/** Where the hair of one picture goes. */
export interface HairSpot {
  readonly style: HairStyle
  readonly female: boolean
  /** Rows the head is moved down by. */
  readonly dy: number
}

/**
 * Paints the hair that lies behind the body in the front view.
 *
 * @param picture - The picture, still without the body.
 * @param spot - The style and place.
 */
export function hairBehind(picture: Picture, { style, female, dy }: HairSpot): void {
  if (style === 'long') {
    picture.part((p) => {
      p.oval('h', [15.5, female ? 11 : 10], [female ? 7.5 : 7.8, female ? 8 : 7])
      p.rect('h', [8, 10], [23, female ? 19 : 16])
    }, { dy })
  }
  if (style === 'ponytail') {
    picture.part((p) => {
      p.stroke('h', 3, [21, 5], [24, 9])
      p.rect('h', [24, 9], [27, 16])
      p.rect('h', [25, 17], [26, 19])
      p.dots('H', [25, 10], [25, 11], [25, 12])
    }, { dy })
  }
}

/**
 * Draws one braid with its tie.
 *
 * @param p - The layer.
 * @param x - The left column.
 */
function braid(p: Layer, x: number): void {
  for (let y = 10; y <= 20; y += 3) {
    p.rect('h', [x, y], [x + 2, y + 1])
    p.dots('h', [x + 1, y + 2])
    p.dots('H', [x, y])
  }
  p.rect('b', [x, 21], [x + 2, 21])
  p.dots('h', [x + 1, 22])
}

/**
 * Paints the knot on top of the head, the same from every side.
 *
 * @param picture - The picture, with the head.
 * @param spot - The style and place.
 */
function knot(picture: Picture, { style, dy }: HairSpot): void {
  if (style !== 'knot') return
  picture.part((p) => {
    p.oval('h', [15.5, 2.5], [3, 2])
    p.dots('H', [14, 2], [15, 2])
    p.rect('g', [13, 4], [18, 4])
  }, { dy })
}

/**
 * Paints the hair over the face in the front view.
 *
 * @param picture - The picture, with the head.
 * @param spot - The style and place.
 */
export function hairFront(picture: Picture, spot: HairSpot): void {
  const { style, female, dy } = spot
  const sides = { short: female ? 14 : 10, long: 14, knot: 9, ponytail: 9, braids: 11 }[style]
  picture.part((p) => {
    p.oval('h', [15.5, 5], [6.8, 3.6])
    p.rect('h', [9, 6], [10, sides])
    p.rect('h', [21, 6], [22, sides])
    p.dots('h', [11, 8], [19, 8])
    p.stroke('H', 1, [12, 3], [17, 3])
    p.dots('H', [11, 4], [12, 4], [18, 4])
    if (female) p.dots('b', [20, 5], [21, 5])
  }, { dy })
  knot(picture, spot)
  if (style !== 'braids') return
  for (const x of [8, 21]) picture.part((p) => braid(p, x), { dy })
}

/**
 * Paints the hair seen from behind, which hides the whole head.
 *
 * @param picture - The picture, with body and head.
 * @param spot - The style and place.
 */
export function hairBack(picture: Picture, spot: HairSpot): void {
  const { style, female, dy } = spot
  const hem = { short: female ? 13 : 12, long: female ? 19 : 16, knot: 11, ponytail: 11, braids: 12 }[style]
  picture.part((p) => {
    p.oval('h', [15.5, 8], [6.8, 6.4])
    p.rect('h', [9, 8], [22, hem])
    p.stroke('H', 1, [12, 3], [18, 3])
    p.dots('H', [11, 4], [12, 4], [19, 5])
  }, { dy })
  knot(picture, spot)
  if (style === 'ponytail') {
    picture.part((p) => {
      p.rect('h', [14, 9], [17, 19])
      p.rect('h', [15, 20], [16, 21])
      p.rect('b', [14, 10], [17, 10])
    }, { dy })
  }
  if (style !== 'braids') return
  for (const x of [10, 19]) picture.part((p) => braid(p, x), { dy })
}

/**
 * Paints the hair seen from the side, facing right.
 *
 * @param picture - The picture, with body and head.
 * @param spot - The style and place.
 */
export function hairSide(picture: Picture, spot: HairSpot): void {
  const { style, female, dy } = spot
  const hem = { short: female ? 13 : 11, long: female ? 19 : 16, knot: 9, ponytail: 9, braids: 10 }[style]
  picture.part((p) => {
    p.oval('h', [15, 5], [6.8, 3.6])
    p.rect('h', [9, 5], [13, hem])
    p.dots('h', [14, 8], [15, 8])
    p.stroke('H', 1, [12, 3], [17, 3])
    if (female) p.dots('b', [11, 5], [12, 5])
  }, { dy })
  knot(picture, spot)
  if (style === 'ponytail') {
    picture.part((p) => {
      p.stroke('h', 3, [9, 6], [6, 10], [6, 16])
      p.dots('b', [9, 7], [10, 8])
    }, { dy })
  }
  if (style === 'braids') picture.part((p) => braid(p, 11), { dy })
}
