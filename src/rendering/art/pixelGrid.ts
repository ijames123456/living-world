/** The pixel grid format, its palette and the operations every picture shares. */

export type PixelGrid = readonly string[]

export const ART_SIZE = 16

/** Colours of the 16 pixel art: terrain, animals, icons and labels. Humans have their own. */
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

/**
 * Flips a pixel grid left to right.
 *
 * @param grid - The grid to flip.
 * @returns A new grid, mirrored.
 */
export const mirror = (grid: PixelGrid): PixelGrid => grid.map((row) => [...row].reverse().join(''))

/**
 * `patch` laid over `grid`: a space keeps the pixel under it.
 *
 * @param grid - The pixel grid underneath.
 * @param patch - The rows to lay over it, by row index.
 * @returns A new grid with the patch applied.
 */
export function overlay(grid: PixelGrid, patch: Readonly<Record<number, string>>): PixelGrid {
  return grid.map((row, y) => {
    const over = patch[y]
    return over ? [...row].map((key, x) => (over[x] === ' ' ? key : over[x]!)).join('') : row
  })
}
