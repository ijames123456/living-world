import { describe, expect, it } from 'vitest'
import { walkStep } from '../../src/rendering/art/animations'
import { followCreature, turnedLeft } from '../../src/rendering/scenes/creatureMotion'

const map = { width: 10, height: 10, wrap: true }

describe('followCreature', () => {
  const start = followCreature(undefined, { x: 0, y: 0 }, 1, map)

  it('stands where it first appears', () => {
    expect(start.from).toEqual(start.to)
  })

  it('remembers where a step began until the next one', () => {
    const stepped = followCreature(start, { x: 1, y: 0 }, 2, map)
    expect(stepped).toEqual({ from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, tick: 2 })
    expect(followCreature(stepped, { x: 1, y: 0 }, 3, map)).toBe(stepped)
  })

  it('slides across the seam of a joined map only', () => {
    expect(followCreature(start, { x: 9, y: 0 }, 2, map).from).toEqual({ x: 0, y: 0 })
    expect(followCreature(start, { x: 9, y: 0 }, 2, { ...map, wrap: false }).from).toEqual({ x: 9, y: 0 })
  })

  it('does not slide over more than one tile', () => {
    expect(followCreature(start, { x: 3, y: 0 }, 2, map).from).toEqual({ x: 3, y: 0 })
  })
})

describe('turnedLeft', () => {
  const at = (x: number, y = 0) => ({ x, y })

  it('turns after a move of several tiles', () => {
    expect([turnedLeft(at(5), at(2), false, map), turnedLeft(at(2), at(5), true, map)]).toEqual([true, false])
  })

  it('goes the short way across the seam and keeps its side without a sideways move', () => {
    expect(turnedLeft(at(0), at(8), false, map)).toBe(true)
    expect(turnedLeft(at(3), at(3, 1), true, map)).toBe(true)
  })
})

describe('walkStep', () => {
  it('stands when still and in the second half of a step', () => {
    expect([walkStep(false, 0, { x: 0, y: 0 }), walkStep(true, 0.5, { x: 0, y: 0 })]).toEqual([0, 0])
  })

  it('leads with each foot in turn, tile by tile', () => {
    expect([walkStep(true, 0, { x: 2, y: 0 }), walkStep(true, 0.4, { x: 3, y: 0 })]).toEqual([1, 2])
  })
})
