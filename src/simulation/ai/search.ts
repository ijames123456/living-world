import { toPos, type GridSize, type TilePos } from '../../shared/utils/grid'

/**
 * Whether searches here step diagonally. Must match `findPath` in
 * `shared/utils/grid.ts`: set it to true once movement goes 8-direction (D-042).
 */
export const DIAGONAL = true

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
  /** Reached tiles in the order they were reached; the first `reached` entries are valid. */
  order: Int32Array
  reached: number
}

// Up, right, down, left, then the diagonals: the order `findPath` uses, so that
// equally short paths are broken the same way.
const STEP_X = [0, 1, 0, -1, 1, 1, -1, -1]
const STEP_Y = [-1, 0, 1, 0, -1, 1, 1, -1]

/** Arrays a search writes into. A fresh set per search costs more than the search. */
export interface SearchBuffers {
  steps: Int32Array
  parent: Int32Array
  queue: Int32Array
}

/**
 * Creates empty search arrays; the first search that uses them sizes them to its map.
 * @returns New buffers of length 0.
 */
export function createSearchBuffers(): SearchBuffers {
  return { steps: new Int32Array(0), parent: new Int32Array(0), queue: new Int32Array(0) }
}

// One set of arrays for every search that is not given its own.
const shared = createSearchBuffers()

const MOVES = DIAGONAL ? 8 : 4

/**
 * Sizes `buffers` for the map and seeds them with `start`, the only reached tile.
 * @param size - The map's size.
 * @param start - The tile the search starts from.
 * @param buffers - The arrays to reallocate if their size differs, then overwrite.
 * @returns The same `buffers`.
 */
function startSearch({ width, height }: GridSize, start: TilePos, buffers: SearchBuffers) {
  if (buffers.steps.length !== width * height) {
    buffers.steps = new Int32Array(width * height)
    buffers.parent = new Int32Array(width * height)
    buffers.queue = new Int32Array(width * height)
  }
  // Only `steps` must be reset: `parent` is read for reached tiles only.
  const { steps, parent, queue } = buffers
  steps.fill(-1)
  const first = start.y * width + start.x
  steps[first] = 0
  parent[first] = -1
  queue[0] = first
  return buffers
}

/**
 * The tile one move `m` away from (`x`, `y`): across a joined edge (D-075), or -1 if that is
 * off a map with hard edges.
 * @param size - The map's size and whether its edges are joined.
 * @param x - The column moved from.
 * @param y - The row moved from.
 * @param m - The index of the move in `STEP_X` and `STEP_Y`.
 * @returns The tile index reached, or -1.
 */
function stepTo({ width, height, wrap }: GridSize, x: number, y: number, m: number): number {
  let nx = x + STEP_X[m]!
  let ny = y + STEP_Y[m]!
  if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
    if (!wrap) return -1
    // A move is one tile, so one fold is enough.
    if (nx < 0) nx = width - 1
    else if (nx >= width) nx = 0
    if (ny < 0) ny = height - 1
    else if (ny >= height) ny = 0
  }
  return ny * width + nx
}

/**
 * Whether move `m` from (`x`, `y`) to tile `next` is diagonal and one of the two tiles it
 * passes is blocked. Those tiles are found from `next`, so a step across a joined edge is
 * checked the same way.
 * @param width - The map's width.
 * @param x - The column moved from.
 * @param y - The row moved from.
 * @param m - The index of the move.
 * @param next - The tile index moved to.
 * @param isPassable - Whether a tile index can be walked on.
 * @returns True if the move cuts a corner; false for a straight move.
 */
function cutsCorner(
  width: number,
  x: number,
  y: number,
  m: number,
  next: number,
  isPassable: (index: number) => boolean,
): boolean {
  if (STEP_X[m] === 0 || STEP_Y[m] === 0) return false
  const nx = next % width
  const ny = (next - nx) / width
  return !(isPassable(y * width + nx) && isPassable(ny * width + x))
}

/**
 * `cutsCorner` where a tile is passable if `tiles[index] === passable`.
 * @param width - The map's width.
 * @param x - The column moved from.
 * @param y - The row moved from.
 * @param m - The index of the move.
 * @param next - The tile index moved to.
 * @param tiles - The value of each tile, indexed like the map.
 * @param passable - The value of a tile that can be walked on.
 * @returns True if the move cuts a corner; false for a straight move.
 */
function cutsCornerIn<T>(
  width: number,
  x: number,
  y: number,
  m: number,
  next: number,
  tiles: readonly T[],
  passable: T,
): boolean {
  if (STEP_X[m] === 0 || STEP_Y[m] === 0) return false
  const nx = next % width
  const ny = (next - nx) / width
  return !(tiles[y * width + nx] === passable && tiles[ny * width + x] === passable)
}

/**
 * Steps from `start` to every tile through passable tiles, with the same moves
 * as `findPath` but without allocating per tile, for searches over a large map.
 * With `isGoal`, stops at the first matching tile, as `findPath` does.
 * @param size - The map's size.
 * @param start - The tile the search starts from.
 * @param isPassable - Whether a tile index can be walked on.
 * @param isGoal - Whether a tile index ends the search.
 * @param buffers - The arrays written into; the shared set by default, overwriting the previous search.
 * @returns The search, backed by `buffers`.
 */
export function searchFrom(
  size: GridSize,
  start: TilePos,
  isPassable: (index: number) => boolean,
  isGoal?: (index: number) => boolean,
  buffers: SearchBuffers = shared,
): Search {
  const { width } = size
  const { steps, parent, queue } = startSearch(size, start, buffers)
  let tail = 1
  for (let head = 0; head < tail; head++) {
    const current = queue[head]!
    if (isGoal?.(current)) return { steps, parent, goal: current, order: queue, reached: tail }
    const x = current % width
    const y = (current - x) / width
    const walked = steps[current]! + 1
    for (let m = 0; m < MOVES; m++) {
      const next = stepTo(size, x, y, m)
      if (next < 0 || steps[next] !== -1 || !isPassable(next)) continue
      // A diagonal step never cuts a corner (D-042).
      if (cutsCorner(width, x, y, m, next, isPassable)) continue
      steps[next] = walked
      parent[next] = current
      queue[tail++] = next
    }
  }
  return { steps, parent, goal: -1, order: queue, reached: tail }
}

/**
 * `searchFrom` without a goal where a tile is passable if `tiles[index] === passable`.
 * The same search, but faster: comparing in place avoids a call per neighbour.
 * @param size - The map's size.
 * @param start - The tile the search starts from.
 * @param tiles - The value of each tile, indexed like the map.
 * @param passable - The value of a tile that can be walked on.
 * @param buffers - The arrays written into; the shared set by default, overwriting the previous search.
 * @returns The complete search, with `goal` -1.
 */
export function searchMatching<T>(
  size: GridSize,
  start: TilePos,
  tiles: readonly T[],
  passable: T,
  buffers: SearchBuffers = shared,
): Search {
  const { width } = size
  const { steps, parent, queue } = startSearch(size, start, buffers)
  let tail = 1
  for (let head = 0; head < tail; head++) {
    const current = queue[head]!
    const x = current % width
    const y = (current - x) / width
    const walked = steps[current]! + 1
    for (let m = 0; m < MOVES; m++) {
      const next = stepTo(size, x, y, m)
      if (next < 0 || steps[next] !== -1 || tiles[next] !== passable) continue
      // A diagonal step never cuts a corner (D-042).
      if (cutsCornerIn(width, x, y, m, next, tiles, passable)) continue
      steps[next] = walked
      parent[next] = current
      queue[tail++] = next
    }
  }
  return { steps, parent, goal: -1, order: queue, reached: tail }
}

/** What `searchGrass` reads and writes while it walks the map. */
interface GrassWalk {
  /** 0 blocked, 1 grass not reached yet, 2 grass reached: one read per neighbour instead of two. */
  state: Uint8Array
  steps: Int32Array
  parent: Int32Array
  queue: Int32Array
  /** The number of tiles reached. */
  tail: number
  /** The tile being expanded, and the steps to its neighbours. */
  from: number
  walked: number
}

// Reused like `shared`: a fresh array per search costs more than the copy.
let grassState = new Uint8Array(0)

/**
 * A working copy of `grass` for one search, with the start marked as reached if it is grass. A
 * start on another tile stays blocked, as the corner rule requires.
 * @param grass - 1 for each passable tile.
 * @param first - The index of the start tile.
 * @returns The reused state array.
 */
function freshState(grass: Uint8Array, first: number): Uint8Array {
  if (grassState.length !== grass.length) grassState = new Uint8Array(grass.length)
  grassState.set(grass)
  if (grassState[first] === 1) grassState[first] = 2
  return grassState
}

/**
 * `searchMatching` over a byte map where 1 is passable: the same moves in the same order, so the
 * result is the same. Inner tiles step without bounds checks; edge tiles go through `stepTo`.
 * @param size - The map's size.
 * @param start - The tile the search starts from.
 * @param grass - 1 for each passable tile, indexed like the map.
 * @param buffers - The arrays written into; the shared set by default, overwriting the previous search.
 * @returns The complete search, with `goal` -1.
 */
export function searchGrass(
  size: GridSize,
  start: TilePos,
  grass: Uint8Array,
  buffers: SearchBuffers = shared,
): Search {
  const { width, height } = size
  const { steps, parent, queue } = startSearch(size, start, buffers)
  const state = freshState(grass, queue[0]!)
  const walk: GrassWalk = { state, steps, parent, queue, tail: 1, from: 0, walked: 0 }
  const lastRow = width * (height - 1)
  for (let head = 0; head < walk.tail; head++) {
    const from = queue[head]!
    walk.from = from
    walk.walked = steps[from]! + 1
    const x = from % width
    if (x === 0 || x === width - 1 || from < width || from >= lastRow) edgeMoves(walk, size)
    else innerMoves(walk, width)
  }
  return { steps, parent, goal: -1, order: queue, reached: walk.tail }
}

/**
 * Adds `next` to the search unless it is blocked or already reached.
 * @param walk - The search in progress.
 * @param next - A neighbour of `walk.from`.
 */
function visit(walk: GrassWalk, next: number): void {
  if (walk.state[next] !== 1) return
  walk.state[next] = 2
  walk.steps[next] = walk.walked
  walk.parent[next] = walk.from
  walk.queue[walk.tail++] = next
}

/**
 * The moves from a tile away from every edge, in the order of `STEP_X`.
 * @param walk - The search in progress.
 * @param width - The map's width.
 */
function innerMoves(walk: GrassWalk, width: number): void {
  const { from } = walk
  visit(walk, from - width)
  visit(walk, from + 1)
  visit(walk, from + width)
  visit(walk, from - 1)
  if (!DIAGONAL) return
  const up = walk.state[from - width] !== 0
  const down = walk.state[from + width] !== 0
  // A diagonal step needs both tiles it passes (D-042).
  if (walk.state[from + 1] !== 0) {
    if (up) visit(walk, from - width + 1)
    if (down) visit(walk, from + width + 1)
  }
  if (walk.state[from - 1] !== 0) {
    if (down) visit(walk, from + width - 1)
    if (up) visit(walk, from - width - 1)
  }
}

/**
 * The moves from an edge tile, across joined edges or stopping at hard ones.
 * @param walk - The search in progress.
 * @param size - The map's size.
 */
function edgeMoves(walk: GrassWalk, size: GridSize): void {
  const x = walk.from % size.width
  const y = (walk.from - x) / size.width
  for (let m = 0; m < MOVES; m++) {
    const next = stepTo(size, x, y, m)
    if (next < 0 || cutsCorner(size.width, x, y, m, next, (index) => walk.state[index] !== 0)) continue
    visit(walk, next)
  }
}

/**
 * The first tile matching `isGoal` in a complete search (one without `isGoal`), or -1.
 * Breadth-first order does not depend on the goal, so this is the tile a search with
 * `isGoal` would stop at, and the path to it is the same.
 * @param search - A complete search.
 * @param isGoal - Whether a tile index is a goal.
 * @returns The tile index, or -1.
 */
export function firstGoal({ order, reached }: Search, isGoal: (index: number) => boolean): number {
  for (let i = 0; i < reached; i++) {
    if (isGoal(order[i]!)) return order[i]!
  }
  return -1
}

/**
 * The path from the search start to `index`, both included.
 * @param size - The map's size.
 * @param search - The search that reached `index`.
 * @param index - The tile index the path ends at.
 * @returns The tiles in walking order.
 */
export function pathTo(size: GridSize, { parent }: Search, index: number): TilePos[] {
  const path: TilePos[] = []
  for (let at = index; at !== -1; at = parent[at]!) {
    path.push(toPos(size, at))
  }
  return path.reverse()
}

/**
 * Like `findPath`, with goals and passability given by tile index. Overwrites the shared search arrays.
 * @param size - The map's size.
 * @param start - The tile the route starts from.
 * @param isGoal - Whether a tile index is a goal.
 * @param isPassable - Whether a tile index can be walked on.
 * @returns The path to the first goal reached, or null if none can be reached.
 */
export function findRoute(
  size: GridSize,
  start: TilePos,
  isGoal: (index: number) => boolean,
  isPassable: (index: number) => boolean,
): TilePos[] | null {
  const search = searchFrom(size, start, isPassable, isGoal)
  return search.goal < 0 ? null : pathTo(size, search, search.goal)
}
