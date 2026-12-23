import type { Sex } from '../../simulation/engine/types'
import { bodiesOf, dressed, humanGrid, shrunk, STAND_LEGS, type Facing } from './humanPixels'
import { mirror, overlay, type PixelGrid } from './pixelGrid'

/**
 * Body poses of a human at work, beside the walk frames. `bend` and `scoop` are bent over, the
 * second with the hands at work; `raise` and `strike` are a blow; `wave` is a gesture.
 */
export const POSES = ['bend', 'scoop', 'raise', 'strike', 'wave'] as const
export type Pose = (typeof POSES)[number]

/** Rows of pixels a pose lays over the body. */
type Patch = Readonly<Record<number, string>>

/** The arms of a pose seen from the front, from the back and from the side, facing right. */
interface Arms {
  readonly down: Patch
  readonly up: Patch
  readonly right: Patch
}

/** Both hands raised beside the head, seen from the front or the back. */
const ARMS_UP: Patch = {
  5: '  os        so  ',
  6: '  os        so  ',
  7: '  oso      oso  ',
  8: '   o        o   ',
  9: '  ..        ..  ',
  10: '  ..        ..  ',
}

/** One hand raised beside the head. */
const HAND_UP: Patch = {
  5: '            so  ',
  6: '            so  ',
  7: '           oso  ',
  8: '            o   ',
  9: '            ..  ',
  10: '            ..  ',
}

/** A child has no rows 9 and 10 (rows 10 and 11 when bent), so each pose also differs outside them. */
const ARMS: Readonly<Record<Pose, Arms>> = {
  bend: { down: {}, up: {}, right: {} },
  scoop: {
    down: { 12: '    osso  osso  ', 13: '     oo    oo   ' },
    up: { 9: '  os        so  ', 12: '  oo        oo  ' },
    right: { 11: '           oo   ', 12: '           sso  ', 13: '           oo   ' },
  },
  raise: {
    down: ARMS_UP,
    up: ARMS_UP,
    right: { 5: ' oo             ', 6: ' os             ', 7: '  so            ', 8: '   oso          ' },
  },
  strike: {
    down: { 9: '  ..        ..  ', 10: '  ..        ..  ', 11: '     osssso     ', 12: '      oooo      ' },
    up: { 8: '  os        so  ', 9: '  oo        oo  ', 10: '  ..        ..  ' },
    right: { 8: '         oo     ', 9: '         oso    ', 10: '          oso   ', 11: '           sso  ', 12: '           oo   ' },
  },
  wave: {
    down: HAND_UP,
    up: HAND_UP,
    right: { 5: '             so ', 6: '             so ', 7: '            so  ', 8: '          oso   ' },
  },
}

/** The inner lock of long hair, put back where the raised arms cross it. */
const LOCK_INNER = '    h      h    '
const HAIR_BESIDE_ARMS = { 5: LOCK_INNER, 6: LOCK_INNER, 7: LOCK_INNER, 8: LOCK_INNER }

/** The poses whose arms pass in front of long hair. */
const ARMS_BY_HEAD: ReadonlySet<Pose> = new Set(['raise', 'wave'])

/**
 * Builds the body of a bent human: one pixel lower on shorter legs; the feet stay where they stand.
 *
 * @param facing - The way the human faces.
 * @param sex - The sex, which picks body, hair and dress.
 * @returns The pixel grid, adult sized.
 */
function bentGrid(facing: Facing, sex?: Sex): PixelGrid {
  const [, shin, foot, gap] = STAND_LEGS
  return dressed(['................', ...bodiesOf(sex)[facing], shin!, foot!, gap!], facing, sex, 1)
}

/**
 * Builds the picture of a human in a pose other than walking.
 *
 * @param facing - The way the human faces.
 * @param pose - The pose to draw.
 * @param sex - The sex, which picks body, hair and dress.
 * @param child - Whether to draw a child, a smaller human.
 * @returns The pixel grid.
 */
export function poseGrid(facing: Facing, pose: Pose, sex?: Sex, child = false): PixelGrid {
  if (facing === 'left') return mirror(poseGrid('right', pose, sex, child))
  const bent = pose === 'bend' || pose === 'scoop'
  const body = bent ? bentGrid(facing, sex) : humanGrid(facing, 0, sex)
  const posed = overlay(body, ARMS[pose][facing])
  const haired = sex === 'female' && facing !== 'right' && ARMS_BY_HEAD.has(pose)
  return shrunk(haired ? overlay(posed, HAIR_BESIDE_ARMS) : posed, child, bent ? 1 : 0)
}
