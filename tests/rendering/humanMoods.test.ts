import { afterEach, describe, expect, it, vi } from 'vitest'
import { FLINCH_MS, moodOf } from '../../src/rendering/art/humanMoods'
import { poseFrame } from '../../src/rendering/art/textures'
import { middle, people, put, standingAt, started } from './sceneHarness'

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

const calm = { id: 'human-1', weary: false }

/** The moods seen over a minute of standing, sampled ten times a second. */
const idleOf = (id: string) =>
  Array.from({ length: 600 }, (_, i) => {
    const { pose, turn = '' } = moodOf({ ...calm, id, nowMs: i * 100 })
    return `${pose}${turn}`
  })

describe('moodOf', () => {
  it('breathes and looks to both sides while nothing is wrong', () => {
    expect(new Set(idleOf('human-1'))).toEqual(new Set(['stand', 'breathe', 'standleft', 'standright']))
  })

  it('keeps two humans out of step', () => {
    expect(idleOf('human-1')).not.toEqual(idleOf('human-2'))
  })

  it('flinches after a bite, over being weary, and then slumps', () => {
    const at = (nowMs: number) => moodOf({ ...calm, weary: true, nowMs, hurtAtMs: 1000 }).pose
    expect([at(1000), at(999 + FLINCH_MS), at(1000 + FLINCH_MS)]).toEqual(['flinch', 'flinch', 'weary'])
  })
})

describe('a human on the map', () => {
  const watched = () => {
    const d = started(false)
    const human = people(d.world)[0]!
    put(human, { x: 20, y: 20 })
    d.frame('placed')
    const image = () => standingAt(d, middle(human.position))[0]!
    return { d, human, image }
  }
  const framesOf = (pose: 'flinch' | 'weary') => (['down', 'left', 'right', 'up'] as const).map((f) => poseFrame(f, pose))

  it('flinches when bitten and stops after a moment', () => {
    const { d, human, image } = watched()
    human.life!.lastAttackedTick = d.world.tick + 1
    d.frame('bitten')
    expect(framesOf('flinch')).toContain(image().frame)
    d.frame('after', FLINCH_MS)
    expect(framesOf('flinch')).not.toContain(image().frame)
  })

  it('slumps while a need is critical', () => {
    const { d, human, image } = watched()
    human.status.critical = ['hunger']
    d.frame('weary')
    expect(framesOf('weary')).toContain(image().frame)
  })
})
