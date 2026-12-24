import type * as Phaser from 'phaser'
import type { CameraFocus } from '../../shared/types/camera'
import type { CopyCameras } from './CopyCameras'
import { DEPTH, TILE_PIXELS } from './worldView'

/** The frames around what the camera was sent to, and how long they stay. */
const FOCUS_FRAME = { colour: 0xfacc15, width: 3, ms: 2000 }

type Point = { x: number; y: number }

/** The yellow frames of a camera request: one around a shelter, or one on each member of a group. */
export class FocusFrames {
  private readonly scene: Phaser.Scene
  private readonly copies: CopyCameras
  private readonly drawnAt: (id: string) => Point | undefined
  /** Made on first use and kept; hidden when not needed. */
  private readonly frames: Phaser.GameObjects.Rectangle[] = []
  private timer?: Phaser.Time.TimerEvent
  /** The humans the frames stay on; empty for a fixed square. */
  private memberIds: readonly string[] = []

  /**
   * Creates the set, still without frames.
   *
   * @param scene - The scene that draws them.
   * @param copies - Tracks new frames for the cameras of a joined map.
   * @param drawnAt - Where a human is drawn now, in world pixels.
   */
  constructor(scene: Phaser.Scene, copies: CopyCameras, drawnAt: (id: string) => Point | undefined) {
    this.scene = scene
    this.copies = copies
    this.drawnAt = drawnAt
  }

  /**
   * Centres the camera on a request and frames it for a moment. A group centres on its first member.
   *
   * @param focus - A square of tiles, or the members of a group.
   */
  show(focus: CameraFocus): void {
    for (const frame of this.frames.slice(1)) frame.setVisible(false)
    if ('memberIds' in focus) this.showMembers(focus.memberIds)
    else this.showSquare(focus.pos, focus.size)
    this.timer?.remove()
    this.timer = this.scene.time.delayedCall(FOCUS_FRAME.ms, () => this.hide())
  }

  /** Keeps the member frames on their humans; one with no sprite has no frame meanwhile. */
  follow(): void {
    this.memberIds.forEach((id, index) => {
      const at = this.drawnAt(id)
      const frame = this.frames[index]!.setVisible(at !== undefined)
      if (at) frame.setPosition(at.x, at.y)
    })
  }

  /**
   * Centres on a square of tiles and frames it.
   *
   * @param pos - Its top left tile.
   * @param size - Its side in tiles.
   */
  private showSquare(pos: Point, size: number): void {
    this.memberIds = []
    const side = size * TILE_PIXELS
    const x = pos.x * TILE_PIXELS + side / 2
    const y = pos.y * TILE_PIXELS + side / 2
    this.scene.cameras.main.centerOn(x, y)
    this.frame(0, side).setSize(side, side).setPosition(x, y).setVisible(true)
  }

  /**
   * Centres on the first member and frames every member that is drawn.
   *
   * @param ids - The members, the one to centre on first.
   */
  private showMembers(ids: readonly string[]): void {
    this.memberIds = ids
    const first = ids[0] === undefined ? undefined : this.drawnAt(ids[0])
    if (first) this.scene.cameras.main.centerOn(first.x, first.y)
    ids.forEach((_, index) => {
      this.frame(index, TILE_PIXELS).setSize(TILE_PIXELS, TILE_PIXELS).setVisible(true)
    })
  }

  /**
   * Gets a frame, making it on first use.
   *
   * @param index - Which frame.
   * @param side - The side of a new frame in world pixels.
   * @returns The frame.
   */
  private frame(index: number, side: number): Phaser.GameObjects.Rectangle {
    // Tracked like the tile highlight, so the copies of a joined map draw it too.
    return (this.frames[index] ??= this.copies.track(
      this.scene.add.rectangle(0, 0, side, side).setDepth(DEPTH.selection).setStrokeStyle(FOCUS_FRAME.width, FOCUS_FRAME.colour),
    ))
  }

  /** Takes every frame away. */
  private hide(): void {
    this.memberIds = []
    for (const frame of this.frames) frame.setVisible(false)
  }
}
