/** How much of the never-seen map a view from a tile would reveal. */
import { wrapAxis, type GridSize } from '../../shared/utils/grid'

/**
 * How many tiles a full view of `radius` covers.
 * @param radius - The view radius.
 * @returns The number of tiles within the radius.
 */
export function viewArea(radius: number): number {
  let fullView = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) fullView++
    }
  }
  return fullView
}

/**
 * How many never-seen tiles would come into view from tile `index`.
 * @param size - The map's size.
 * @param unseen - 1 for each never-seen tile, indexed like the map.
 * @param index - The tile index viewed from.
 * @param radius - The view radius.
 * @returns The number of never-seen tiles within the radius.
 */
export function unseenAround(size: GridSize, unseen: Uint8Array, index: number, radius: number): number {
  const { width, height } = size
  const x = index % width
  const y = (index - x) / width
  // Only a view that reaches a joined edge needs folding; inside, both give the same count.
  const inside = x >= radius && y >= radius && x + radius < width && y + radius < height
  if (size.wrap && !inside) return unseenAroundWrapped(size, unseen, index, radius)
  let count = 0
  for (let ny = Math.max(0, y - radius); ny <= Math.min(height - 1, y + radius); ny++) {
    const dy = ny - y
    for (let nx = Math.max(0, x - radius); nx <= Math.min(width - 1, x + radius); nx++) {
      const dx = nx - x
      if (dx * dx + dy * dy <= radius * radius) count += unseen[ny * width + nx]!
    }
  }
  return count
}

/**
 * `unseenAround` where the view goes on across the joined edges (D-075).
 * @param size - The map's size.
 * @param unseen - 1 for each never-seen tile, indexed like the map.
 * @param index - The tile index viewed from.
 * @param radius - The view radius.
 * @returns The number of never-seen tiles within the radius.
 */
function unseenAroundWrapped(size: GridSize, unseen: Uint8Array, index: number, radius: number): number {
  const { width, height } = size
  const x = index % width
  const y = (index - x) / width
  let count = 0
  for (let dy = -radius; dy <= radius; dy++) {
    const row = wrapAxis(y + dy, height) * width
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) count += unseen[row + wrapAxis(x + dx, width)]!
    }
  }
  return count
}
