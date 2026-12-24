import { describe, expect, it } from 'vitest'
import { ACTION_FRAMES, ANIMAL_FRAMES } from '../../src/rendering/art/animalPixels'
import { POUNCE_MS, creatureFrame } from '../../src/rendering/art/creatureActions'

const still = { id: 'deer-1', moving: false, alpha: 1 }
const { deer, wolf } = ACTION_FRAMES

/** The frames seen over a minute of standing, sampled ten times a second. */
const idleOf = (kind: 'deer' | 'wolf', id: string) =>
  Array.from({ length: 600 }, (_, i) => creatureFrame(kind, { ...still, id, nowMs: i * 100 }))

describe('creatureFrame', () => {
  it('walks while moving, whatever the time', () => {
    const frames = [0, 0.25, 0.5, 0.75].map((alpha) =>
      creatureFrame('deer', { ...still, moving: true, alpha, nowMs: 3000 }),
    )
    expect(frames).toEqual([1, 2, 3, 4])
  })

  it('grazes and looks about while a deer stands', () => {
    expect(new Set(idleOf('deer', 'deer-1'))).toEqual(new Set([0, deer.graze, deer.chew, deer.alert, deer.lookBack]))
  })

  it('looks about and sniffs while a wolf stands, without pouncing', () => {
    expect(new Set(idleOf('wolf', 'wolf-1'))).toEqual(new Set([0, wolf.alert, wolf.sniff]))
  })

  it('keeps two animals out of step, the same way every time', () => {
    expect(idleOf('deer', 'deer-1')).not.toEqual(idleOf('deer', 'deer-2'))
    expect(idleOf('deer', 'deer-1')).toEqual(idleOf('deer', 'deer-1'))
  })

  it('crouches then leaps after a bite, even while moving, and then goes back', () => {
    const at = (nowMs: number) => creatureFrame('wolf', { ...still, id: 'wolf-1', moving: true, alpha: 0, nowMs, bitAtMs: 1000 })
    expect([at(1000), at(1200), at(1000 + POUNCE_MS)]).toEqual([wolf.crouch, wolf.leap, 1])
  })

  it('has a picture for every frame it picks', () => {
    for (const kind of ['deer', 'wolf'] as const) {
      expect(Math.max(...Object.values(ACTION_FRAMES[kind]))).toBe(ANIMAL_FRAMES[kind].length - 1)
    }
  })
})

describe('a sleeping animal (D-113)', () => {
  const state = { id: 'deer-1', moving: false, asleep: true, alpha: 1, nowMs: 5000 }

  it.each(['deer', 'wolf'] as const)('%s lies in its sleeping picture', (kind) => {
    expect(creatureFrame(kind, state)).toBe(ACTION_FRAMES[kind].sleep)
  })

  it('still shows its last step before it lies down', () => {
    expect(creatureFrame('deer', { ...state, moving: true, alpha: 0.5 })).not.toBe(deer.sleep)
  })

  it('shows the pounce before it lies down', () => {
    expect(creatureFrame('wolf', { ...state, bitAtMs: state.nowMs })).toBe(wolf.crouch)
  })
})
