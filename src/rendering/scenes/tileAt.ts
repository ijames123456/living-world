import type { GridSize, TilePos } from '../../shared/utils/grid'

/** The tile under a world position, or null off the map. */
export function tileAt(worldX: number, worldY: number, size: GridSize, tilePixels: number): TilePos | null {
  const x = Math.floor(worldX / tilePixels)
  const y = Math.floor(worldY / tilePixels)
  return x >= 0 && y >= 0 && x < size.width && y < size.height ? { x, y } : null
}
