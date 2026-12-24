import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACTION_FRAMES } from '../../src/rendering/art/animalPixels'
import { listAnimals, listWolves } from '../../src/simulation/selectors'
import { drive, newWorld } from './sceneHarness'

/** A scene on a world whose animals always rest, or never do. */
function scene(resting: boolean) {
  const world = newWorld(false)
  const rest = resting ? { periodTicks: 10, restTicks: 10 } : undefined
  world.config.animals.rest = rest
  world.config.wolves!.rest = rest
  world.humans = {}
  const d = drive(false, world)
  d.start()
  return { world, d }
}

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)

describe('sleeping animals on the scene (D-113)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('lie in the sleeping picture with a Z each', () => {
    const { world, d } = scene(true)
    const lines = d.frame('asleep').join('\n')
    const sleepers = listAnimals(world).length + listWolves(world).length
    expect(lines.match(new RegExp(`setFrame\\(${ACTION_FRAMES.deer.sleep}\\)`, 'g'))).toHaveLength(sleepers)
    expect(lines.match(/setTexture\(.?icon-z/g)).toHaveLength(sleepers)
  })

  it('show no Z without a rest cycle', () => {
    const { d } = scene(false)
    expect(d.frame('awake').join('\n')).not.toMatch(/icon-z/)
  })
})
