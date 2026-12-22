/** Pointer movement below this many pixels still counts as a click. */
export const CLICK_TOLERANCE = 4

/**
 * Tells a drag (pan the view) from a click (select a human). No Phaser here,
 * so it can be tested on its own.
 */
export class DragTracker {
  private last: { x: number; y: number } | null = null
  private travelled = 0

  /**
   * Starts a drag at a point.
   *
   * @param x - The pointer x position.
   * @param y - The pointer y position.
   */
  start(x: number, y: number): void {
    this.last = { x, y }
    this.travelled = 0
  }

  /**
   * Pixels moved since the last call; zero when no drag has started.
   *
   * @param x - The pointer x position.
   * @param y - The pointer y position.
   * @returns The movement along each axis, in pixels.
   */
  move(x: number, y: number): { dx: number; dy: number } {
    if (!this.last) return { dx: 0, dy: 0 }
    const dx = x - this.last.x
    const dy = y - this.last.y
    this.last = { x, y }
    this.travelled += Math.abs(dx) + Math.abs(dy)
    return { dx, dy }
  }

  /**
   * Ends the drag. True when it moved so little that it was a click.
   *
   * @returns True for a click, false for a drag or when no drag had started.
   */
  end(): boolean {
    const wasDrag = this.last !== null
    this.last = null
    return wasDrag && this.travelled <= CLICK_TOLERANCE
  }

  /** Whether a drag has started and not ended. */
  get dragging(): boolean {
    return this.last !== null
  }

  /** True once the pointer has moved too far for the gesture to be a click. */
  get pastClick(): boolean {
    return this.last !== null && this.travelled > CLICK_TOLERANCE
  }
}
