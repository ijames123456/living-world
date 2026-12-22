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

/**
 * The row-major array index of the tile at `pos`; no wrapping or bounds check.
 * @param size Map dimensions and whether its edges join.
 * @param pos A position on the map.
 * @returns The index of the tile.
 */
export function toIndex(size: GridSize, pos: TilePos): number {
  return pos.y * size.width + pos.x
}

/**
 * The tile at `index`.
 * @param width Width of the map in tiles.
 * @param index Row-major tile index.
 * @returns The position of that tile.
 */
export function toPos({ width }: GridSize, index: number): TilePos {
  const x = index % width
  return { x, y: (index - x) / width }
}

/**
 * Whether `pos` lies inside the map's raw coordinates, wrapping or not.
 * @param size Map dimensions and whether its edges join.
 * @param pos Position to test.
 * @returns True when the position is within the width and height.
 */
export function inBounds(size: GridSize, pos: TilePos): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < size.width && pos.y < size.height
}

/**
 * `value` folded into 0..length-1.
 * @param value Coordinate, possibly negative or past the end.
 * @param length Number of tiles along the axis.
 * @returns The folded coordinate.
 */
export function wrapAxis(value: number, length: number): number {
  return ((value % length) + length) % length
}

/**
 * The map tile at `pos`: `pos` itself when it is on the map, the same tile folded back onto
 * the map when the edges join, or null when it is off a map with hard edges.
 * @param size Map dimensions and whether its edges join.
 * @param pos Position that may be off the map.
 * @returns The position on the map (`pos` itself, not a copy, when already on it), or null.
 */
export function wrapPos(size: GridSize, pos: TilePos): TilePos | null {
  if (inBounds(size, pos)) return pos
  if (!size.wrap) return null
  return { x: wrapAxis(pos.x, size.width), y: wrapAxis(pos.y, size.height) }
}

/**
 * Index of the tile at (`x`, `y`) after `wrapPos`, or -1 when it is off the map.
 * @param size Map dimensions and whether its edges join.
 * @param x Column, may be off the map.
 * @param y Row, may be off the map.
 * @returns The tile index, or -1.
 */
export function indexAt(size: GridSize, x: number, y: number): number {
  const { width, height } = size
  if (x >= 0 && y >= 0 && x < width && y < height) return y * width + x
  if (!size.wrap) return -1
  return wrapAxis(y, height) * width + wrapAxis(x, width)
}

/**
 * Signed offset from `from` to `to` along an axis of `length` tiles: the plain difference on
 * a map with hard edges, the shorter way round when the edges join (half way: forward).
 * @param from Start coordinate on the axis.
 * @param to End coordinate on the axis.
 * @param length Number of tiles along the axis.
 * @param wrap Whether the two ends of the axis join.
 * @returns The signed number of tiles from `from` to `to`.
 */
export function axisDelta(from: number, to: number, length: number, wrap = false): number {
  const d = to - from
  if (!wrap) return d
  const folded = wrapAxis(d, length)
  return folded > length / 2 ? folded - length : folded
}

/**
 * `Math.abs(axisDelta(...))`, cheaper: distances are measured in scans over a whole map.
 * @param from Start coordinate on the axis.
 * @param to End coordinate on the axis.
 * @param length Number of tiles along the axis.
 * @param wrap Whether the two ends of the axis join.
 * @returns The unsigned number of tiles between the two.
 */
export function axisDistance(from: number, to: number, length: number, wrap = false): number {
  let d = Math.abs(to - from)
  if (!wrap) return d
  if (d >= length) d %= length
  return d > length / 2 ? length - d : d
}

/**
 * The offset from `a` to `b`, the shorter way round when the edges join.
 * @param size Map dimensions and whether its edges join.
 * @param a Position the offset starts at.
 * @param b Position the offset ends at.
 * @returns Signed column and row offsets.
 */
export function delta(size: GridSize, a: TilePos, b: TilePos): { dx: number; dy: number } {
  return {
    dx: axisDelta(a.x, b.x, size.width, size.wrap),
    dy: axisDelta(a.y, b.y, size.height, size.wrap),
  }
}

/**
 * Chebyshev distance: the number of king moves between two tiles.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The number of king moves.
 */
export function distance(size: GridSize, a: TilePos, b: TilePos): number {
  return distanceTo(size, a, b.x, b.y)
}

/**
 * `distance` from `a` to the tile (`x`, `y`) without making a position, for scans over a whole map.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param x Column of the second tile.
 * @param y Row of the second tile.
 * @returns The number of king moves.
 */
export function distanceTo(size: GridSize, a: TilePos, x: number, y: number): number {
  return Math.max(axisDistance(a.x, x, size.width, size.wrap), axisDistance(a.y, y, size.height, size.wrap))
}

/**
 * Orthogonal steps between two tiles.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The column distance plus the row distance.
 */
export function manhattan(size: GridSize, a: TilePos, b: TilePos): number {
  return axisDistance(a.x, b.x, size.width, size.wrap) + axisDistance(a.y, b.y, size.height, size.wrap)
}

/**
 * Squared straight-line distance, for circles such as vision.
 * @param size Map dimensions and whether its edges join.
 * @param a First tile.
 * @param b Second tile.
 * @returns The squared straight-line distance.
 */
export function distanceSquared(size: GridSize, a: TilePos, b: TilePos): number {
  const dx = axisDistance(a.x, b.x, size.width, size.wrap)
  const dy = axisDistance(a.y, b.y, size.height, size.wrap)
  return dx * dx + dy * dy
}

/**
 * The four orthogonal neighbours: up, right, down, left. Off-map ones are left out.
 * @param size Map dimensions and whether its edges join.
 * @param pos Tile whose neighbours are wanted.
 * @returns The neighbouring positions, folded onto the map when the edges join.
 */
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
 * @param size Map dimensions and whether its edges join.
 * @param index Index of the tile.
 * @param x Column of that tile.
 * @param side Direction: 0 up, 1 right, 2 down, 3 left.
 * @returns The neighbour's index, or -1.
 */
function sideIndex(size: GridSize, index: number, x: number, side: number): number {
  if (side === 0 || side === 2) return verticalIndex(size, index, side === 0)
  return horizontalIndex(size, index, x, side === 1)
}

/**
 * The neighbour of `index` above (`up`) or below it, or -1 when that is off the map.
 * @param width Width of the map in tiles.
 * @param height Height of the map in tiles.
 * @param wrap Whether the edges join.
 * @param index Index of the tile.
 * @param up True for the tile above, false for the one below.
 * @returns The neighbour's index, or -1.
 */
function verticalIndex({ width, height, wrap }: GridSize, index: number, up: boolean): number {
  const lastRow = width * (height - 1)
  if (up) {
    if (index >= width) return index - width
    return wrap ? index + lastRow : -1
  }
  if (index < lastRow) return index + width
  return wrap ? index - lastRow : -1
}

/**
 * The neighbour of `index` (column `x`) to the right (`right`) or left of it, or -1 when off the map.
 * @param width Width of the map in tiles.
 * @param wrap Whether the edges join.
 * @param index Index of the tile.
 * @param x Column of that tile.
 * @param right True for the tile to the right, false for the one to the left.
 * @returns The neighbour's index, or -1.
 */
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
 * @param size Map dimensions and whether its edges join.
 * @param cells One value per tile, indexed like the map.
 * @param index Index of the tile whose neighbours are checked.
 * @param value Value to look for, compared by identity.
 * @returns True if at least one neighbour holds the value.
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
 * Whether a neighbour exists on the map and a walker may stand on it.
 * @param tile The neighbour, or null when it falls off the map.
 * @param isPassable Whether a walker may stand on a tile; not called for null.
 * @returns True when the tile can be stepped on.
 */
function isOpen(tile: TilePos | null, isPassable: (pos: TilePos) => boolean): tile is TilePos {
  return tile !== null && isPassable(tile)
}

/**
 * Tiles a walker can step to from `pos`: the four orthogonal neighbours, then
 * (if `diagonal`) the four diagonal ones. A diagonal step never cuts a corner,
 * so both orthogonal tiles beside it must be passable too (D-042), also across a joined edge.
 * @param size Map dimensions and whether its edges join.
 * @param pos Tile the walker stands on.
 * @param isPassable Whether a walker may stand on a tile.
 * @param diagonal Whether diagonal steps are allowed.
 * @returns The passable tiles one step away, orthogonal ones first.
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
  const upTile = wrapPos(size, { x, y: y - 1 })
  const rightTile = wrapPos(size, { x: x + 1, y })
  const downTile = wrapPos(size, { x, y: y + 1 })
  const leftTile = wrapPos(size, { x: x - 1, y })
  const up = isOpen(upTile, isPassable)
  const right = isOpen(rightTile, isPassable)
  const down = isOpen(downTile, isPassable)
  const left = isOpen(leftTile, isPassable)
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
    const corner = wrapPos(size, { x: x + dx, y: y + dy })
    if (isOpen(corner, isPassable)) result.push(corner)
  }
  return result
}

/**
 * Breadth-first search from `start` through passable tiles, in 8 directions
 * without corner cutting unless `diagonal` is false (D-042). Returns the path
 * to the first tile matching `isGoal`, or null.
 * @param size Map dimensions and whether its edges join.
 * @param start Tile the search starts from.
 * @param isGoal Whether a tile is a destination.
 * @param isPassable Whether a walker may stand on a tile.
 * @param diagonal Whether diagonal steps are allowed.
 * @returns The shortest path including `start` and the goal, or null if no goal is reachable.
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
 * @param size Map dimensions and whether its edges join.
 * @param start Tile the fill starts from.
 * @param isPassable Whether a walker may stand on a tile.
 * @returns One flag per tile, indexed like the map; all false if `start` is not passable.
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

/**
 * Steps from `start` to every tile (8 directions, no corner cutting); -1 if unreachable.
 * @param size Map dimensions and whether its edges join.
 * @param start Tile counted as step 0, not tested for passability.
 * @param isPassable Whether a walker may stand on a tile.
 * @returns One step count per tile, indexed like the map.
 */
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
