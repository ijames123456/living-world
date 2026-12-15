import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import {
  distance,
  findPath,
  inBounds,
  neighbors4,
  stepsFrom,
  toIndex,
  type GridSize,
  type TilePos,
} from '../../shared/utils/grid'
import type { Traits } from '../engine/types'
import type { Memory } from '../memory/memory'

const NOISE_STEPS = 3

/** A remembered walkable tile next to one never seen. */
export function isFrontier(size: GridSize, memory: Memory, pos: TilePos): boolean {
  return (
    memory.tiles[toIndex(size, pos)] === 'grass' &&
    neighbors4(size, pos).some((next) => memory.tiles[toIndex(size, next)] === null)
  )
}

/** How many never-seen tiles would come into view from `pos`. */
function unseenAround(size: GridSize, memory: Memory, pos: TilePos, radius: number): number {
  let unseen = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const near = { x: pos.x + dx, y: pos.y + dy }
      if (dx * dx + dy * dy > radius * radius || !inBounds(size, near)) continue
      if (memory.tiles[toIndex(size, near)] === null) unseen++
    }
  }
  return unseen
}

/**
 * Picks where to explore next, using only remembered tiles. Frontiers that are
 * close and would reveal much are preferred. Curious humans lean away from home and cautious ones stay near it. With nothing left to discover,
 * returns a random known tile near home to roam to.
 */
export function chooseExplorePath(
  size: GridSize,
  memory: Memory,
  from: TilePos,
  personality: Traits,
  rng: RngState,
  {
    visionRadius,
    exploreGain,
    ai: { roamRadius },
  }: { visionRadius: number; exploreGain: number; ai: { roamRadius: number } },
): TilePos[] | null {
  const walkable = (pos: TilePos) => memory.tiles[toIndex(size, pos)] === 'grass'
  const steps = stepsFrom(size, from, walkable)
  const shelter = Object.values(memory.places).find((place) => place.kind === 'shelter')
  const home = shelter?.pos ?? from
  const homePull = personality.caution - personality.curiosity

  let target: TilePos | null = null
  let best = Infinity
  const reachable: TilePos[] = []
  for (let y = 0; y < size.height; y++) {
    for (let x = 0; x < size.width; x++) {
      const pos = { x, y }
      const walked = steps[toIndex(size, pos)]!
      if (walked <= 0) continue
      if (distance(home, pos) <= roamRadius) reachable.push(pos)
      if (!isFrontier(size, memory, pos)) continue
      const cost =
        walked +
        homePull * distance(home, pos) +
        nextFloat(rng) * NOISE_STEPS -
        exploreGain * unseenAround(size, memory, pos, visionRadius)
      if (cost < best) {
        best = cost
        target = pos
      }
    }
  }
  if (!target && reachable.length > 0) {
    target = reachable[nextInt(rng, 0, reachable.length - 1)]!
  }
  if (!target) return null
  const goal = target
  return findPath(size, from, (p) => p.x === goal.x && p.y === goal.y, walkable)
}
