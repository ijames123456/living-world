import { afterEach, describe, expect, it, vi } from 'vitest'
import { middle, people, put, shelterOf, started, viewCentre, type Drive } from './sceneHarness'

// V3_COMMUNITIES.md section 8: a group button frames every member.

vi.mock('phaser', async () => (await import('./fakePhaser')).phaserModule)
afterEach(() => vi.unstubAllGlobals())

function grouped(): Drive {
  const d = started(false)
  const [a, b] = people(d.world)
  put(a!, { x: 40, y: 40 })
  put(b!, { x: 90, y: 90 })
  for (const human of [a!, b!]) human.memory.group = { id: `${a!.id}:0`, sinceTick: 0, home: { x: 1, y: 1 }, members: {} }
  d.store.setPaused(true)
  d.store.focusGroup(`${a!.id}:0`)
  d.frame('focus')
  return d
}

const frames = ({ phaser }: Drive) =>
  phaser.objects.filter(({ name, visible }) => name.startsWith('rectangle#') && name !== 'rectangle#1' && visible)

describe('group focus', () => {
  it('frames each member and centres on the founder', () => {
    const d = grouped()
    expect(frames(d).map(({ x, y }) => ({ x, y }))).toEqual([middle({ x: 40, y: 40 }), middle({ x: 90, y: 90 })])
    expect(viewCentre(d)).toEqual(middle({ x: 40, y: 40 }))
  })

  it('keeps a frame on a member that moves, then takes the frames away', () => {
    const d = grouped()
    put(people(d.world)[1]!, { x: 91, y: 90 })
    d.frame('moved', 100)
    expect(frames(d)[1]).toMatchObject(middle({ x: 91, y: 90 }))
    d.frame('done', 2000)
    expect(frames(d)).toEqual([])
  })

  it('centres on the first member by id when the founder has left', () => {
    const d = started(false)
    const [a, b] = people(d.world)
    put(b!, { x: 90, y: 90 })
    b!.memory.group = { id: `${a!.id}:0`, sinceTick: 0, home: { x: 1, y: 1 }, members: {} }
    d.store.setPaused(true)
    d.store.focusGroup(`${a!.id}:0`)
    d.frame('focus')
    expect(frames(d)).toHaveLength(1)
    expect(viewCentre(d)).toEqual(middle({ x: 90, y: 90 }))
  })

  it('frames a member inside a shelter at the middle of the shelter', () => {
    const d = grouped()
    const shelter = shelterOf(d)
    put(people(d.world)[1]!, shelter.pos, { kind: 'rest', targetId: shelter.id, workTicks: 1 })
    d.frame('inside', 100)
    const half = shelter.size / 2 - 0.5
    expect(frames(d)[1]).toMatchObject(middle({ x: shelter.pos.x + half, y: shelter.pos.y + half }))
  })
})
