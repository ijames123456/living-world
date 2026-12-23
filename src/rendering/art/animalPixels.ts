import { overlay, type PixelGrid } from './pixelGrid'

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
