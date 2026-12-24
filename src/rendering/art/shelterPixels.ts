/**
 * The shelter as one picture: a thatched roof over log walls, the door at the south middle (D-109).
 * It is painted for a whole shelter, so it is scaled to the footprint instead of being cut in tiles.
 */
import type { PixelGrid } from './pixelGrid'
import { Picture } from './shapes'

/** The side of the shelter picture, in art pixels. */
export const SHELTER_ART_SIZE = 96

/** Colours of the hut. */
export const SHELTER_PALETTE: Readonly<Record<string, string>> = {
  o: '#2e1c22', // outline
  g: '#6c4828', // wood
  h: '#4a2c20', // wood shade
  F: '#b8894f', // door frame
  d: '#24161a', // doorway
  y: '#d9b45c', // thatch
  Y: '#b88f42', // thatch shade
  z: '#8f6c30', // thatch deep shade
  m: '#8a8578', // stone
}

/** The first and last row of the roof. */
const ROOF_TOP = 8
const ROOF_BOTTOM = 58

/**
 * Paints the log wall, the doorway and its frame.
 *
 * @param picture - The picture to paint on.
 */
function paintWall(picture: Picture): void {
  picture.part((layer) => {
    layer.rect('g', [16, 54], [79, 86])
    for (let x = 18; x <= 78; x += 6) layer.rect('h', [x, 54], [x + 2, 86])
  })
  picture.part((layer) => layer.rect('d', [38, 62], [57, 86]))
  picture.part((layer) => {
    layer.rect('F', [35, 62], [37, 87])
    layer.rect('F', [58, 62], [60, 87])
    layer.rect('F', [35, 59], [60, 62])
  })
}

/**
 * Paints the dome of thatch with its straws and ragged eave.
 *
 * @param picture - The picture to paint on.
 */
function paintRoof(picture: Picture): void {
  picture.part((layer) => {
    for (let y = ROOF_TOP; y <= ROOF_BOTTOM; y++) {
      const turn = ((y - ROOF_TOP) / (ROOF_BOTTOM - ROOF_TOP)) * (Math.PI / 2)
      const half = Math.round(6 + 40 * Math.sin(turn))
      layer.rect('y', [47 - half, y], [48 + half, y])
    }
  })
  picture.part((layer) => {
    for (let i = -7; i <= 7; i++) layer.ribbon(i % 2 ? 'Y' : 'z', 1, [47 + i, 10], [47 + i * 6, 57])
    for (let x = 4; x <= 90; x += 5) layer.rect('Y', [x, 57], [x + 1, 60 + (x % 3)])
  }, { outline: false })
}

/**
 * Paints the ridge log with its crossed poles, and the foundation stones.
 *
 * @param picture - The picture to paint on.
 */
function paintFittings(picture: Picture): void {
  picture.part((layer) => {
    layer.rect('g', [38, 12], [57, 15])
    layer.ribbon('g', 3, [46, 9], [38, 1])
    layer.ribbon('g', 3, [48, 9], [56, 1])
  })
  for (const x of [13, 22, 73, 82]) picture.part((layer) => layer.oval('m', [x, 87], [5, 3.5]))
}

/**
 * Paints the whole shelter.
 *
 * @returns The picture, transparent around the hut.
 */
export function shelterGrid(): PixelGrid {
  const picture = new Picture(SHELTER_ART_SIZE)
  paintWall(picture)
  paintRoof(picture)
  paintFittings(picture)
  return picture.grid()
}
