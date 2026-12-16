import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { listHumans, listStructures, shelterOccupancy } from '../../src/simulation/selectors'
import { doorOf, entryOf, occupantsOf } from '../../src/simulation/world/shelters'

const GRID = { width: 16, height: 16 }
const area = { pos: { x: 4, y: 4 }, size: 3 }

describe('shelter geometry', () => {
  it('puts the door at the middle of the south side', () => {
    expect(doorOf(area)).toEqual({ x: 5, y: 6 })
  })

  it('enters from the tile outside the door', () => {
    expect(entryOf(GRID, area)).toEqual({ x: 5, y: 7 })
  })

  it('folds the entry tile across a joined edge and has none beyond a hard one', () => {
    const bottom = { pos: { x: 4, y: 13 }, size: 3 }
    expect(entryOf({ ...GRID, wrap: true }, bottom)).toEqual({ x: 5, y: 0 })
    expect(entryOf(GRID, bottom)).toBeNull()
  })
})

describe('shelter occupancy', () => {
  function restingWorld() {
    const world = createWorld({ seed: 1, sim: structuredClone(DEFAULT_CONFIG) })
    const { id } = listStructures(world)[0]!
    const [inside, arriving, outside] = listHumans(world)
    Object.assign(inside!.activity, { kind: 'rest', targetId: id, workTicks: 1 })
    Object.assign(arriving!.activity, { kind: 'rest', targetId: id, workTicks: 0 })
    Object.assign(outside!.activity, { kind: 'rest', targetId: null, workTicks: 5 })
    return { world, id, inside: inside! }
  }

  it('counts only humans past their first rest tick', () => {
    const { world, id } = restingWorld()
    expect(occupantsOf(world, id)).toBe(1)
    expect(shelterOccupancy(world)).toEqual({ [id]: { inside: 1, capacity: DEFAULT_CONFIG.shelterCapacity } })
  })

  it('leaves out the human that asks', () => {
    const { world, id, inside } = restingWorld()
    expect(occupantsOf(world, id, inside)).toBe(0)
  })
})
