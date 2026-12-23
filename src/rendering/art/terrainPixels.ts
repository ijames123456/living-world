import type { PixelGrid } from './pixelGrid'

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
