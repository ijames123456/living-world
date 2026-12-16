import { wrapPos, type GridSize, type TilePos } from '../../shared/utils/grid'

/**
 * The tile under a world position. Off a map with hard edges it is null; on a joined map
 * (D-075) a position past an edge is folded back onto the map, so a copy shows its own tile.
 */
export function tileAt(worldX: number, worldY: number, size: GridSize, tilePixels: number): TilePos | null {
  return wrapPos(size, { x: Math.floor(worldX / tilePixels), y: Math.floor(worldY / tilePixels) })
}
