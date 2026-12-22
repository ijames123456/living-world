export interface TilePos {
  x: number
  y: number
}

export interface GridSize {
  width: number
  height: number
  /**
   * The edges join (D-075): stepping off one side comes back on the opposite side, and every
   * distance is the shortest way round. Absent or false: the map has hard edges.
   */
  wrap?: boolean
}

export function toIndex(size: GridSize, pos: TilePos): number {
  return pos.y * size.width + pos.x
}

/** The tile at `index`. */
export function toPos({ width }: GridSize, index: number): TilePos {
  const x = index % width
  return { x, y: (index - x) / width }
}

/** Whether `pos` lies inside the map's raw coordinates, wrapping or not. */
export function inBounds(size: GridSize, pos: TilePos): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < size.width && pos.y < size.height
}

/** `value` folded into 0..length-1. */
export function wrapAxis(value: number, length: number): number {
  return ((value % length) + length) % length
}

/**
 * The map tile at `pos`: `pos` itself when it is on the map, the same tile folded back onto
 * the map when the edges join, or null when it is off a map with hard edges.
 */
export function wrapPos(size: GridSize, pos: TilePos): TilePos | null {
  if (inBounds(size, pos)) return pos
  if (!size.wrap) return null
  return { x: wrapAxis(pos.x, size.width), y: wrapAxis(pos.y, size.height) }
}

/** Index of the tile at (`x`, `y`) after `wrapPos`, or -1 when it is off the map. */
export function indexAt(size: GridSize, x: number, y: number): number {
  const { width, height } = size
  if (x >= 0 && y >= 0 && x < width && y < height) return y * width + x
  if (!size.wrap) return -1
  return wrapAxis(y, height) * width + wrapAxis(x, width)
}

/**
 * Signed offset from `from` to `to` along an axis of `length` tiles: the plain difference on
 * a map with hard edges, the shorter way round when the edges join (half way: forward).
 */
export function axisDelta(from: number, to: number, length: number, wrap = false): number {
  const d = to - from
  if (!wrap) return d
  const folded = wrapAxis(d, length)
  return folded > length / 2 ? folded - length : folded
}

/** `Math.abs(axisDelta(...))`, cheaper: distances are measured in scans over a whole map. */
export function axisDistance(from: number, to: number, length: number, wrap = false): number {
  let d = Math.abs(to - from)
  if (!wrap) return d
  if (d >= length) d %= length
  return d > length / 2 ? length - d : d
}

/** The offset from `a` to `b`, the shorter way round when the edges join. */
export function delta(size: GridSize, a: TilePos, b: TilePos): { dx: number; dy: number } {
  return {
    dx: axisDelta(a.x, b.x, size.width, size.wrap),
    dy: axisDelta(a.y, b.y, size.height, size.wrap),
  }
}

/** Chebyshev distance: the number of king moves between two tiles. */
export function distance(size: GridSize, a: TilePos, b: TilePos): number {
  return distanceTo(size, a, b.x, b.y)
}

/** `distance` from `a` to the tile (`x`, `y`) without making a position, for scans over a whole map. */
export function distanceTo(size: GridSize, a: TilePos, x: number, y: number): number {
  return Math.max(axisDistance(a.x, x, size.width, size.wrap), axisDistance(a.y, y, size.height, size.wrap))
}

/** Orthogonal steps between two tiles. */
export function manhattan(size: GridSize, a: TilePos, b: TilePos): number {
  return axisDistance(a.x, b.x, size.width, size.wrap) + axisDistance(a.y, b.y, size.height, size.wrap)
}

/** Squared straight-line distance, for circles such as vision. */
export function distanceSquared(size: GridSize, a: TilePos, b: TilePos): number {
  const dx = axisDistance(a.x, b.x, size.width, size.wrap)
  const dy = axisDistance(a.y, b.y, size.height, size.wrap)
  return dx * dx + dy * dy
}

/** The four orthogonal neighbours: up, right, down, left. Off-map ones are left out. */
export function neighbors4(size: GridSize, { x, y }: TilePos): TilePos[] {
  const result: TilePos[] = []
  for (const pos of [
    { x, y: y - 1 },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x - 1, y },
  ]) {
    const tile = wrapPos(size, pos)
    if (tile) result.push(tile)
  }
  return result
}

/**
 * Index of the neighbour of tile `index` (column `x`) one step up (0), right (1), down (2) or
 * left (3), or -1 when that is off the map. No allocation, for scans over a whole map.
 */
function sideIndex(size: GridSize, index: number, x: number, side: number): number {
  if (side === 0 || side === 2) return verticalIndex(size, index, side === 0)
  return horizontalIndex(size, index, x, side === 1)
}

/** The neighbour of `index` above (`up`) or below it, or -1 when that is off the map. */
function verticalIndex({ width, height, wrap }: GridSize, index: number, up: boolean): number {
  const lastRow = width * (height - 1)
  if (up) {
    if (index >= width) return index - width
    return wrap ? index + lastRow : -1
  }
  if (index < lastRow) return index + width
  return wrap ? index - lastRow : -1
}

/** The neighbour of `index` (column `x`) to the right (`right`) or left of it, or -1 when off the map. */
function horizontalIndex({ width, wrap }: GridSize, index: number, x: number, right: boolean): number {
  if (right) {
    if (x < width - 1) return index + 1
    return wrap ? index - (width - 1) : -1
  }
  if (x > 0) return index - 1
  return wrap ? index + width - 1 : -1
}

/**
 * Whether one of the four orthogonal neighbours of tile `index` holds `value` in `cells`
 * (indexed like the map). A frontier is grass beside a never-seen (null) tile; a drinking spot
 * is grass beside water (D-023).
 */
export function besideValue<T>(size: GridSize, cells: readonly T[], index: number, value: T): boolean {
  const { width, height } = size
  const x = index % width
  // Away from the edges, which is nearly every tile, no side needs folding or checking.
  if (x > 0 && x < width - 1 && index >= width && index < width * (height - 1)) {
    return (
      cells[index - width] === value ||
      cells[index + 1] === value ||
      cells[index + width] === value ||
      cells[index - 1] === value
    )
  }
  for (let side = 0; side < 4; side++) {
    const next = sideIndex(size, index, x, side)
    if (next >= 0 && cells[next] === value) return true
  }
  return false
}

/**
 * Tiles a walker can step to from `pos`: the four orthogonal neighbours, then
 * (if `diagonal`) the four diagonal ones. A diagonal step never cuts a corner,
 * so both orthogonal tiles beside it must be passable too (D-042), also across a joined edge.
 */
export function moveTargets(
  size: GridSize,
  pos: TilePos,
  isPassable: (pos: TilePos) => boolean,
  diagonal: boolean,
): TilePos[] {
  const { x, y } = pos
  const result: TilePos[] = []
  // Each neighbour is tested once; the diagonals reuse the orthogonal answers.
  const at = (nx: number, ny: number): TilePos | null => wrapPos(size, { x: nx, y: ny })
  const open = (tile: TilePos | null): tile is TilePos => tile !== null && isPassable(tile)
  const upTile = at(x, y - 1)
  const rightTile = at(x + 1, y)
  const downTile = at(x, y + 1)
  const leftTile = at(x - 1, y)
  const up = open(upTile)
  const right = open(rightTile)
  const down = open(downTile)
  const left = open(leftTile)
  if (up) result.push(upTile)
  if (right) result.push(rightTile)
  if (down) result.push(downTile)
  if (left) result.push(leftTile)
  if (!diagonal) return result
  for (const [a, b, dx, dy] of [
    [up, right, 1, -1],
    [down, right, 1, 1],
    [down, left, -1, 1],
    [up, left, -1, -1],
  ] as const) {
    if (!a || !b) continue
    const corner = at(x + dx, y + dy)
    if (open(corner)) result.push(corner)
  }
  return result
}

/**
 * Breadth-first search from `start` through passable tiles, in 8 directions
 * without corner cutting unless `diagonal` is false (D-042). Returns the path
 * to the first tile matching `isGoal`, or null.
 */
export function findPath(
  size: GridSize,
  start: TilePos,
  isGoal: (pos: TilePos) => boolean,
  isPassable: (pos: TilePos) => boolean,
  diagonal = true,
): TilePos[] | null {
  const queue: TilePos[] = [start]
  const parent = new Map<number, TilePos | null>([[toIndex(size, start), null]])
  // for...of visits items pushed during the loop, so the array works as a queue.
  for (const current of queue) {
    if (isGoal(current)) {
      const path: TilePos[] = []
      for (let step: TilePos | null = current; step; step = parent.get(toIndex(size, step))!) {
        path.push(step)
      }
      return path.reverse()
    }
    for (const next of moveTargets(size, current, isPassable, diagonal)) {
      const index = toIndex(size, next)
      if (parent.has(index)) continue
      parent.set(index, current)
      queue.push(next)
    }
  }
  return null
}

/**
 * Marks every tile reachable from `start` through 4-connected passable tiles.
 * Without corner cutting, 8 directions reach exactly the same tiles.
 */
export function floodFill(
  size: GridSize,
  start: TilePos,
  isPassable: (pos: TilePos) => boolean,
): boolean[] {
  const reached = new Array<boolean>(size.width * size.height).fill(false)
  if (!isPassable(start)) return reached
  const queue: TilePos[] = [start]
  reached[toIndex(size, start)] = true
  for (const current of queue) {
    for (const next of neighbors4(size, current)) {
      const index = toIndex(size, next)
      if (reached[index] || !isPassable(next)) continue
      reached[index] = true
      queue.push(next)
    }
  }
  return reached
}

/** Steps from `start` to every tile (8 directions, no corner cutting); -1 if unreachable. */
export function stepsFrom(
  size: GridSize,
  start: TilePos,
  isPassable: (pos: TilePos) => boolean,
): number[] {
  const steps = new Array<number>(size.width * size.height).fill(-1)
  const queue: TilePos[] = [start]
  steps[toIndex(size, start)] = 0
  for (const current of queue) {
    for (const next of moveTargets(size, current, isPassable, true)) {
      const index = toIndex(size, next)
      if (steps[index] !== -1) continue
      steps[index] = steps[toIndex(size, current)]! + 1
      queue.push(next)
    }
  }
  return steps
}
