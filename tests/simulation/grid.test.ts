import { describe, expect, it } from 'vitest'
import { findPath, floodFill, stepsFrom, type TilePos } from '../../src/shared/utils/grid'

const size = { width: 5, height: 5 }
const open = () => true

describe('8-direction movement (D-042)', () => {
  it('crosses open ground diagonally in as many steps as the larger offset', () => {
    const path = findPath(size, { x: 0, y: 0 }, (p) => p.x === 4 && p.y === 4, open)!
    expect(path).toHaveLength(5)
    expect(stepsFrom(size, { x: 0, y: 0 }, open)[4 * 5 + 4]).toBe(4)
  })

  it('still moves in four directions when diagonal is off', () => {
    const path = findPath(size, { x: 0, y: 0 }, (p) => p.x === 4 && p.y === 4, open, false)!
    expect(path).toHaveLength(9)
  })

  it('does not cut a corner when one orthogonal tile is blocked', () => {
    const blocked = (p: TilePos) => !(p.x === 1 && p.y === 0)
    const path = findPath(size, { x: 0, y: 0 }, (p) => p.x === 1 && p.y === 1, blocked)!
    expect(path).toHaveLength(3)
    expect(path[1]).toEqual({ x: 0, y: 1 })
  })

  it('cannot squeeze between two diagonal obstacles', () => {
    const wall = (p: TilePos) => !(p.x === 2 && p.y === 1) && !(p.x === 1 && p.y === 2)
    const steps = stepsFrom(size, { x: 1, y: 1 }, wall)
    expect(steps[2 * 5 + 2]).toBe(6)
  })

  it('reaches exactly the tiles a 4-direction fill reaches', () => {
    const wall = (p: TilePos) => p.x !== 2 || p.y === 4
    const reached = floodFill(size, { x: 0, y: 0 }, wall)
    const steps = stepsFrom(size, { x: 0, y: 0 }, wall)
    expect(steps.map((s) => s >= 0)).toEqual(reached)
  })
})
