import type { CameraFocus } from '../../shared/types/camera'
import type { WorldState } from '../../simulation/engine/types'
import { ART_SIZE } from '../art/pixels'

export const TILE_PIXELS = ART_SIZE

/** Drawing order: terrain is 0. */
export const DEPTH = { structure: 1, resource: 2, animal: 3, selection: 4, human: 5, label: 6 }

/** What the scene needs from the application. */
export interface WorldView {
  readonly world: WorldState
  selectedHumanId(): string | null
  selectHuman(id: string): void
  /** True while the camera should stay on the selected human. */
  isFollowing(): boolean
  setFollowing(following: boolean): void
  /** What to centre on and frame, once; null when nothing was asked. */
  takeFocus(): CameraFocus | null
  /** Camera zoom level. */
  zoom(): number
  zoomIn(): void
  zoomOut(): void
  previousPosition(id: string): { x: number; y: number } | undefined
  /** Progress towards the next tick, 0..1. */
  alpha(): number
  /** `select` picks humans and bushes; any other tool acts on tiles (V2.1, D-078). */
  toolMode(): string
  /** Whether the current tool can act on the tile under the pointer; null when off the map. */
  checkTile(tile: { x: number; y: number } | null): boolean
  pickTile(tile: { x: number; y: number }): void
}
