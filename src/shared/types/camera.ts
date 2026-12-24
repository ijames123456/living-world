import type { TilePos } from '../utils/grid'

/** What the camera is asked to show: a square of tiles, or each member of a group. */
export type CameraFocus = { pos: TilePos; size: number } | { memberIds: readonly string[] }
