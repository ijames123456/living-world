import { describe, expect, it } from 'vitest'
import { ANIMATIONS, animationFor, barFill, facedTile, frameAt } from '../../src/rendering/art/animations'
import {
  ART_SIZE,
  BAR_STEPS,
  FACINGS,
  ICONS,
  PALETTE,
  POSES,
  barGrid,
  humanGrid,
  poseGrid,
  type PixelGrid,
} from '../../src/rendering/art/pixels'
import { idle } from '../../src/simulation/human/activity'
import { createWorld } from '../../src/simulation/engine/createWorld'

const colours = (grid: PixelGrid) => [...grid.join('')].filter((key) => key !== '.' && key !== 'c' && !PALETTE[key])

describe('pose grids', () => {
  const poses = FACINGS.flatMap((facing) => POSES.map((pose) => [facing, pose] as const))

  it.each(poses)('%s %s is a full tile in palette colours and differs from standing', (facing, pose) => {
    const grid = poseGrid(facing, pose)
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: ART_SIZE }, () => ART_SIZE))
    expect(colours(grid)).toEqual([])
    expect(grid).not.toEqual(humanGrid(facing, 0))
  })
})

describe('icons and bar', () => {
  it.each(Object.entries(ICONS))('%s is 7 x 7 in palette colours', (_, grid) => {
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: 7 }, () => 7))
    expect(colours(grid)).toEqual([])
  })

  it('fills the bar with the work done, clamped to its width', () => {
    expect([barFill(0, 30), barFill(15, 30), barFill(30, 30), barFill(99, 30)]).toEqual([0, 6, BAR_STEPS, BAR_STEPS])
    expect(barGrid(0)).not.toEqual(barGrid(BAR_STEPS))
    expect(barGrid(5).every((row) => row.length === BAR_STEPS + 2)).toBe(true)
  })
})

describe('activity animations', () => {
  const drinking = { activity: { ...idle(0), kind: 'drink' as const } }

  it('plays only once the human has arrived', () => {
    expect(animationFor(drinking, false)).toBe(ANIMATIONS.drink)
    expect(animationFor(drinking, true)).toBeNull()
    expect(animationFor({ activity: { ...drinking.activity, path: [{ x: 1, y: 1 }] } }, false)).toBeNull()
    expect(animationFor({ activity: idle(0) }, false)).toBeNull()
  })

  it('cycles the frames by real time', () => {
    const animation = ANIMATIONS.converse!
    const at = (ms: number) => frameAt(animation, ms).icon
    expect([at(0), at(animation.frameMs), at(2 * animation.frameMs)]).toEqual(['talk', 'talkQuiet', 'talk'])
  })

  it('faces the water, the partner or nothing', () => {
    const world = createWorld({ seed: 1 })
    const [human, partner] = Object.values(world.humans)
    const { x, y } = human!.position
    world.map.tiles[y * world.map.width + x + 1] = 'water'
    expect(facedTile(world, human!, 'water')).toEqual({ x: x + 1, y })
    human!.activity = { ...idle(0), kind: 'converse', targetId: partner!.id }
    expect(facedTile(world, human!, 'partner')).toEqual(partner!.position)
    expect(facedTile(world, human!, 'keep')).toBeNull()
  })
})
