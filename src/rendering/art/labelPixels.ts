import type { PixelGrid } from './pixelGrid'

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
