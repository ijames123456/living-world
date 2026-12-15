export interface TilePos {
  x: number
  y: number
}

export interface GridSize {
  width: number
  height: number
}

export function toIndex(size: GridSize, pos: TilePos): number {
  return pos.y * size.width + pos.x
}

export function inBounds(size: GridSize, pos: TilePos): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < size.width && pos.y < size.height
}

export function neighbors4(size: GridSize, { x, y }: TilePos): TilePos[] {
  return [
    { x, y: y - 1 },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x - 1, y },
  ].filter((pos) => inBounds(size, pos))
}

/**
 * Tiles a walker can step to from `pos`: the four orthogonal neighbours, then
 * (if `diagonal`) the four diagonal ones. A diagonal step never cuts a corner,
 * so both orthogonal tiles beside it must be passable too (D-042).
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
  const open = (nx: number, ny: number): boolean =>
    nx >= 0 && ny >= 0 && nx < size.width && ny < size.height && isPassable({ x: nx, y: ny })
  const up = open(x, y - 1)
  const right = open(x + 1, y)
  const down = open(x, y + 1)
  const left = open(x - 1, y)
  if (up) result.push({ x, y: y - 1 })
  if (right) result.push({ x: x + 1, y })
  if (down) result.push({ x, y: y + 1 })
  if (left) result.push({ x: x - 1, y })
  if (!diagonal) return result
  if (up && right && open(x + 1, y - 1)) result.push({ x: x + 1, y: y - 1 })
  if (down && right && open(x + 1, y + 1)) result.push({ x: x + 1, y: y + 1 })
  if (down && left && open(x - 1, y + 1)) result.push({ x: x - 1, y: y + 1 })
  if (up && left && open(x - 1, y - 1)) result.push({ x: x - 1, y: y - 1 })
  return result
}

/** Chebyshev distance: the number of king moves between two tiles. */
export function distance(a: TilePos, b: TilePos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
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
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!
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
  for (let head = 0; head < queue.length; head++) {
    for (const next of neighbors4(size, queue[head]!)) {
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
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head]!
    for (const next of moveTargets(size, current, isPassable, true)) {
      const index = toIndex(size, next)
      if (steps[index] !== -1) continue
      steps[index] = steps[toIndex(size, current)]! + 1
      queue.push(next)
    }
  }
  return steps
}
