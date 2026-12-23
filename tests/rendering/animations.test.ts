import { describe, expect, it } from 'vitest'
import { ANIMATIONS, animationFor, barFill, facedTile, frameAt, strideFrame } from '../../src/rendering/art/animations'
import {
  BAR_STEPS,
  FACINGS,
  HUMAN_PALETTE,
  HUMAN_SIZE,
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

const colours = (grid: PixelGrid, palette: Readonly<Record<string, string>> = PALETTE) =>
  [...grid.join('')].filter((key) => key !== '.' && !palette[key])

describe('pose grids', () => {
  const poses = FACINGS.flatMap((facing) => POSES.map((pose) => [facing, pose] as const))

  it.each(poses)('%s %s is a full tile in palette colours and differs from standing', (facing, pose) => {
    const grid = poseGrid(facing, pose)
    expect(grid.map((row) => row.length)).toEqual(Array.from({ length: HUMAN_SIZE }, () => HUMAN_SIZE))
    expect(colours(grid, { ...HUMAN_PALETTE, h: '#000', H: '#000' })).toEqual([])
    expect(grid).not.toEqual(humanGrid(facing, 0))
  })
})

describe('stride frames', () => {
  it('stands at 0 and goes through the four walk frames over one tile', () => {
    expect([0, 0.5, 0.99].map((alpha) => strideFrame(false, alpha))).toEqual([0, 0, 0])
    expect([0, 0.24, 0.25, 0.5, 0.75, 0.99, 1].map((alpha) => strideFrame(true, alpha))).toEqual([1, 1, 2, 3, 4, 4, 4])
  })
})

describe('working movement', () => {
  const moving = Object.entries(ANIMATIONS).filter(([kind, def]) => def && kind !== 'rest')

  it.each(moving)('%s changes the picture between its frames, for every human', (_, def) => {
    for (const sex of ['male', 'female'] as const) {
      for (const child of [false, true]) {
        for (const facing of FACINGS) {
          const pictures = def!.frames.map(({ pose }) =>
            (pose === 'stand' ? humanGrid(facing, 0, { sex, child }) : poseGrid(facing, pose, { sex, child })).join(),
          )
          expect(new Set(pictures).size, `${sex} ${child} ${facing}`).toBe(def!.frames.length)
        }
      }
    }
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
  const drinking = { position: { x: 1, y: 1 }, activity: { ...idle(0), kind: 'drink' as const } }

  it('plays only once the human has arrived', () => {
    const world = createWorld({ seed: 1 })
    expect(animationFor(world, drinking, false)).toBe(ANIMATIONS.drink)
    expect(animationFor(world, drinking, true)).toBeNull()
    expect(animationFor(world, { ...drinking, activity: { ...drinking.activity, path: [{ x: 1, y: 1 }] } }, false)).toBeNull()
    expect(animationFor(world, { ...drinking, activity: idle(0) }, false)).toBeNull()
  })

  it('shows a partner activity only beside the partner', () => {
    const world = createWorld({ seed: 1 })
    const [human, partner] = Object.values(world.humans)
    human!.position = { x: 5, y: 5 }
    for (const kind of ['socialize', 'converse', 'share_food'] as const) {
      human!.activity = { ...idle(0), kind, targetId: partner!.id }
      partner!.position = { x: 8, y: 5 }
      expect(animationFor(world, human!, false)).toBeNull()
      partner!.position = { x: 6, y: 5 }
      expect(animationFor(world, human!, false)).toBe(ANIMATIONS[kind])
    }
  })

  it('cycles the frames by real time', () => {
    const animation = ANIMATIONS.converse!
    const at = (ms: number) => frameAt(animation, ms).icon
    expect([at(0), at(animation.frameMs), at(2 * animation.frameMs)]).toEqual(['talk', 'talkQuiet', 'talk'])
  })

  it('faces a bush gathered from beside, and keeps its way on the bush itself (D-082)', () => {
    const world = createWorld({ seed: 1 })
    const [human] = Object.values(world.humans)
    const bush = Object.values(world.resources).find((r) => r.kind === 'food')!
    human!.activity = { ...idle(0), kind: 'gather', targetId: bush.id }
    human!.position = { x: bush.pos.x - 1, y: bush.pos.y }
    expect(ANIMATIONS.gather!.face).toBe('bush')
    expect(facedTile(world, human!, 'bush')).toEqual(bush.pos)
    human!.position = { ...bush.pos }
    expect(facedTile(world, human!, 'bush')).toBeNull()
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
