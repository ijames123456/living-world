import { type GridSize, type TilePos } from '../../shared/utils/grid'

/**
 * Whether searches here step diagonally. Must match `findPath` in
 * `shared/utils/grid.ts`: set it to true once movement goes 8-direction (D-042).
 */
export const DIAGONAL = false

/**
 * Breadth-first search result over a whole map, indexed like the map. The
 * arrays are reused by the next search, so read them before searching again.
 */
export interface Search {
  /** Steps from the start; -1 if unreachable. */
  steps: Int32Array
  /** The tile each reached tile was first entered from; -1 for the start. */
  parent: Int32Array
  /** The first tile found that matches `isGoal`, or -1. */
  goal: number
}

// Up, right, down, left, then the diagonals: the order `findPath` uses, so that
// equally short paths are broken the same way.
const STEPS: [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, -1],
  [-1, 1],
]

// One set of arrays for every search: a fresh set per search costs more than the search.
let buffers = { steps: new Int32Array(0), parent: new Int32Array(0), queue: new Int32Array(0) }

/**
 * Steps from `start` to every tile through passable tiles, with the same moves
 * as `findPath` but without allocating per tile, for searches over a large map.
 * With `isGoal`, stops at the first matching tile, as `findPath` does.
 */
export function searchFrom(
  size: GridSize,
  start: TilePos,
  isPassable: (index: number) => boolean,
  isGoal?: (index: number) => boolean,
): Search {
  const { width, height } = size
  if (buffers.steps.length !== width * height) {
    buffers = {
      steps: new Int32Array(width * height),
      parent: new Int32Array(width * height),
      queue: new Int32Array(width * height),
    }
  }
  // Only `steps` must be reset: `parent` is read for reached tiles only.
  const { steps, parent, queue } = buffers
  steps.fill(-1)
  const moves = DIAGONAL ? 8 : 4
  const first = start.y * width + start.x
  steps[first] = 0
  parent[first] = -1
  queue[0] = first
  let tail = 1
  for (let head = 0; head < tail; head++) {
    const current = queue[head]!
    if (isGoal?.(current)) return { steps, parent, goal: current }
    const x = current % width
    const y = (current - x) / width
    for (let m = 0; m < moves; m++) {
      const [dx, dy] = STEPS[m]!
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const next = ny * width + nx
      if (steps[next] !== -1 || !isPassable(next)) continue
      // A diagonal step never cuts a corner (D-042).
      if (dx !== 0 && dy !== 0 && !(isPassable(y * width + nx) && isPassable(ny * width + x))) {
        continue
      }
      steps[next] = steps[current]! + 1
      parent[next] = current
      queue[tail++] = next
    }
  }
  return { steps, parent, goal: -1 }
}

/** The path from the search start to `index`, both included. */
export function pathTo(size: GridSize, { parent }: Search, index: number): TilePos[] {
  const path: TilePos[] = []
  for (let at = index; at !== -1; at = parent[at]!) {
    path.push({ x: at % size.width, y: Math.floor(at / size.width) })
  }
  return path.reverse()
}

/** Like `findPath`, with goals and passability given by tile index. */
export function findRoute(
  size: GridSize,
  start: TilePos,
  isGoal: (index: number) => boolean,
  isPassable: (index: number) => boolean,
): TilePos[] | null {
  const search = searchFrom(size, start, isPassable, isGoal)
  return search.goal < 0 ? null : pathTo(size, search, search.goal)
}
