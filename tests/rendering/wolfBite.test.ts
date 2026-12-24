import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACTION_FRAMES } from '../../src/rendering/art/animalPixels'
import { WOLVES, middle, people, put, started } from './sceneHarness'

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

/** A scene with one wolf beside one human, seen once. */
const faceOff = (side: -1 | 1) => {
  const d = started(false)
  const human = people(d.world)[0]!
  const wolf = Object.values(d.world.wolves!)[0]!
  put(human, { x: 20 + side, y: 20 })
  wolf.pos = { x: 20, y: 20 }
  d.world.wolves = { [wolf.id]: wolf }
  d.frame('placed')
  const image = () => d.drawn(WOLVES).find(({ x, y }) => x === middle(wolf.pos).x && y === middle(wolf.pos).y)!
  const bite = () => {
    wolf.satedUntil += 720
    human.life!.lastAttackedTick = d.world.tick + 1
  }
  return { d, image, bite }
}

describe('a wolf that bites', () => {
  it.each([-1, 1] as const)('pounces towards the human on side %i, then stands again', (side) => {
    const { d, image, bite } = faceOff(side)
    bite()
    d.frame('bite')
    expect([image().frame, image().flipX]).toEqual([ACTION_FRAMES.wolf.crouch, side < 0])
    d.frame('leap', 250)
    expect(image().frame).toBe(ACTION_FRAMES.wolf.leap)
    d.frame('after', 300)
    expect([ACTION_FRAMES.wolf.crouch, ACTION_FRAMES.wolf.leap]).not.toContain(image().frame)
  })
})
