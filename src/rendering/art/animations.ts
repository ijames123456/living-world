/**
 * How each activity looks once the human has arrived (D-080). Rendering only: a new activity
 * needs one row in `ANIMATIONS`, and a new picture one grid in `pixels.ts`.
 */
import { manhattan, neighbors4, type TilePos } from '../../shared/utils/grid'
import type { Human, Tile, WorldState } from '../../simulation/engine/types'
import { getTile } from '../../simulation/selectors'
import { BAR_STEPS, type IconName, type Pose } from './pixels'

export interface AnimationFrame {
  /** `stand` is the first walk frame. */
  pose: Pose | 'stand'
  icon: IconName
  /** Where the icon sits from the human's middle, in world pixels; over the head when absent. */
  iconAt?: readonly [x: number, y: number]
}

/** What the human turns to; `keep` leaves it as it walked in. */
export type FaceRule = 'keep' | 'water' | 'tree' | 'bush' | 'target' | 'partner' | 'prey'

export interface AnimationDef {
  /** Shown one after another, over and over. */
  frames: readonly AnimationFrame[]
  /** Real time each frame shows, whatever the simulation speed. */
  frameMs: number
  face: FaceRule
  /** Shows how far the shelter is built. */
  progress?: boolean
}

/**
 * Builds a two-frame working animation, with the icon over both.
 *
 * @param icon - The icon shown over the human.
 * @param first - The pose of the first frame.
 * @param second - The pose of the second frame.
 * @returns The frames.
 */
const work = (icon: IconName, first: Pose | 'stand', second: Pose): AnimationFrame[] => [
  { pose: first, icon },
  { pose: second, icon },
]

/** Null: nothing to show beyond walking and standing. */
export const ANIMATIONS: Readonly<Record<Human['activity']['kind'], AnimationDef | null>> = {
  idle: null,
  explore: null,
  drink: { frames: work('drop', 'bend', 'scoop'), frameMs: 450, face: 'water' },
  gather: { frames: work('berry', 'bend', 'scoop'), frameMs: 400, face: 'bush' },
  gather_wood: { frames: work('axe', 'raise', 'strike'), frameMs: 300, face: 'tree' },
  eat: { frames: work('bite', 'bend', 'scoop'), frameMs: 350, face: 'keep' },
  rest: {
    frames: [
      { pose: 'lie', icon: 'zSmall', iconAt: [-4, -5] },
      { pose: 'lie', icon: 'zBig', iconAt: [-2, -10] },
    ],
    frameMs: 800,
    face: 'keep',
  },
  socialize: { frames: work('ask', 'stand', 'wave'), frameMs: 600, face: 'partner' },
  converse: {
    frames: [
      { pose: 'wave', icon: 'talk' },
      { pose: 'stand', icon: 'talkQuiet' },
    ],
    frameMs: 500,
    face: 'partner',
  },
  share_food: { frames: work('give', 'stand', 'strike'), frameMs: 450, face: 'partner' },
  hunt: { frames: work('spear', 'raise', 'strike'), frameMs: 300, face: 'prey' },
  build: { frames: work('hammer', 'raise', 'strike'), frameMs: 300, face: 'target', progress: true },
}

/**
 * The animation to play now, or null while walking or with nothing to show. One aimed at a
 * partner also waits until the two are side by side.
 *
 * @param world - The world.
 * @param human - The activity and position of the human.
 * @param moving - Whether the human is moving in this tick.
 * @returns The animation, or null.
 */
export function animationFor(
  world: WorldState,
  human: Pick<Human, 'activity' | 'position'>,
  moving: boolean,
): AnimationDef | null {
  const { activity, position } = human
  if (moving || activity.path.length > 0) return null
  const animation = ANIMATIONS[activity.kind]
  if (animation?.face !== 'partner') return animation
  const partner = world.humans[activity.targetId ?? '']
  return partner && manhattan(world.map, position, partner.position) === 1 ? animation : null
}

/**
 * The walk frame of a human on its way to a tile: the four frames of a stride, one after another.
 *
 * @param moving - Whether it moves in this tick.
 * @param alpha - How far between the last and the current tick the picture is, from 0 to 1.
 * @returns 0 standing, 1 to 4 walking.
 */
export function strideFrame(moving: boolean, alpha: number): number {
  return moving ? 1 + Math.min(3, Math.floor(alpha * 4)) : 0
}

/**
 * The walk frame of a creature on its way to a tile: a step for the first half of the way, then
 * standing. The step alternates with the tile, so each foot leads in turn.
 *
 * @param moving - Whether it moves in this tick.
 * @param alpha - How far between the last and the current tick the picture is, from 0 to 1.
 * @param to - The tile it moves to.
 * @returns 0 standing, 1 or 2 stepping.
 */
export function walkStep(moving: boolean, alpha: number, to: { x: number; y: number }): number {
  if (!moving || alpha >= 0.5) return 0
  return 1 + ((to.x + to.y) % 2)
}

/**
 * Picks the frame to show at a point in time, looping over the frames.
 *
 * @param def - The animation, with its frames and the length of each frame.
 * @param timeMs - The time in milliseconds.
 * @returns The frame to draw.
 */
export function frameAt({ frames, frameMs }: AnimationDef, timeMs: number): AnimationFrame {
  return frames[Math.floor(timeMs / frameMs) % frames.length]!
}

/**
 * Finds a neighbouring tile of a given kind.
 *
 * @param world - The world.
 * @param from - The tile to look around.
 * @param tile - The tile kind to find.
 * @returns The position of the first neighbour of that kind, or null.
 */
function besideTile(world: WorldState, from: TilePos, tile: Tile): TilePos | null {
  return neighbors4(world.map, from).find((p) => getTile(world.map, p.x, p.y) === tile) ?? null
}

/**
 * The bush gathered from beside (D-082); null on the bush itself, as before solid bushes.
 *
 * @param world - The world.
 * @param human - The human who gathers.
 * @returns The position of the bush, or null when the target is missing or not one tile away.
 */
function besideBush(world: WorldState, { activity, position }: Human): TilePos | null {
  const bush = world.resources[activity.targetId ?? '']
  return bush && manhattan(world.map, position, bush.pos) === 1 ? bush.pos : null
}

const FACED: Readonly<Record<FaceRule, (world: WorldState, human: Human) => TilePos | null>> = {
  /**
   * Turns to nothing.
   *
   * @returns Null: the human keeps its facing.
   */
  keep: () => null,
  /**
   * Finds the water the human turns to.
   *
   * @param world - The world.
   * @param human - The human.
   * @returns A neighbouring water tile, or null.
   */
  water: (world, { position }) => besideTile(world, position, 'water'),
  /**
   * Finds the tree the human turns to.
   *
   * @param world - The world.
   * @param human - The human.
   * @returns A neighbouring tree tile, or null.
   */
  tree: (world, { position }) => besideTile(world, position, 'tree'),
  bush: besideBush,
  /**
   * Finds the target tile the human turns to.
   *
   * @param _ - The world, unused.
   * @param human - The human.
   * @returns The target tile of its activity.
   */
  target: (_, { activity }) => activity.target,
  /**
   * Finds the partner the human turns to.
   *
   * @param world - The world.
   * @param human - The human.
   * @returns The position of the partner, or null when there is none.
   */
  partner: (world, { activity }) => world.humans[activity.targetId ?? '']?.position ?? null,
  /**
   * Finds the prey the human turns to.
   *
   * @param world - The world.
   * @param human - The human.
   * @returns The position of the prey, or null when there is none.
   */
  prey: (world, { activity }) => world.animals?.[activity.targetId ?? '']?.pos ?? null,
}

/**
 * The tile the human turns to while it works, or null to stay as it is.
 *
 * @param world - The world.
 * @param human - The human at work.
 * @param rule - What the activity turns the human to.
 * @returns The tile position, or null.
 */
export function facedTile(world: WorldState, human: Human, rule: FaceRule): TilePos | null {
  return FACED[rule](world, human)
}

/**
 * Pixels of the progress bar filled after `done` of `total` ticks.
 *
 * @param done - Ticks of work done.
 * @param total - Ticks of work needed.
 * @returns A count from 0 to `BAR_STEPS`.
 */
export function barFill(done: number, total: number): number {
  return Math.max(0, Math.min(BAR_STEPS, Math.floor((done / total) * BAR_STEPS)))
}
