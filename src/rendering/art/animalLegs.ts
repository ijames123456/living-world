/**
 * What deer and wolves share: the size of their pictures and the jointed leg.
 */
import { Picture, type Point } from './shapes'

/** The side of an animal picture, in art pixels. Drawn at half scale, so an animal covers one tile. */
export const ANIMAL_SIZE = 32

/** Frames of one stride. */
export const STRIDE = 4

/** `[forward, lift]` of a foot in each frame of a stride. */
const SWING: readonly Point[] = [[3, 0], [0, 0], [-3, 0], [0, 2]]

/** The joints of one leg when standing. */
export interface Bones {
  readonly hip: Point
  readonly knee: Point
  readonly foot: Point
}

/** Where a leg is in the stride: `frame` -1 stands, `phase` sets the legs apart. */
interface Gait {
  readonly frame: number
  readonly phase: number
}

/** A leg that is not walking. */
export const STILL: Gait = { frame: -1, phase: 0 }

/** Coat and hoof palette keys of a leg. */
export type LegColours = readonly [coat: string, hoof: string]

/**
 * Paints one jointed leg; the knee follows the foot half way.
 *
 * @param picture - The picture to paint on.
 * @param bones - The joints when standing.
 * @param gait - The frame and the phase of this leg.
 * @param colours - The coat and the hoof.
 */
export function leg(picture: Picture, { hip, knee, foot }: Bones, { frame, phase }: Gait, [coat, hoof]: LegColours): void {
  const [forward, lift] = frame < 0 ? [0, 0] : SWING[(frame + phase) % STRIDE]!
  const sole: Point = [foot[0] + forward, foot[1] - lift]
  const bend: Point = [knee[0] + Math.round(forward / 2), knee[1] - (lift ? 1 : 0)]
  picture.part((p) => {
    p.ribbon(coat, 3, [hip[0] - 1, hip[1] - 2], [hip[0] - 1, hip[1]])
    p.ribbon(coat, 2, hip, bend, sole)
    p.ribbon(hoof, 2, [sole[0], sole[1] - 1], sole)
  })
}
