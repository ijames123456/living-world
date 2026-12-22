/** At most one zoom step in this many milliseconds: a trackpad sends a stream of wheel events. */
export const WHEEL_STEP_MS = 150

/** Turns wheel events into single zoom steps. No Phaser here, so it can be tested on its own. */
export class WheelSteps {
  private steppedAt = -Infinity

  /**
   * 1 to zoom in (wheel up), -1 to zoom out, 0 for none. `now` is in milliseconds.
   *
   * @param deltaY - The vertical wheel movement; negative is up.
   * @param now - The time in milliseconds.
   * @returns The zoom step to take.
   */
  step(deltaY: number, now: number): -1 | 0 | 1 {
    if (deltaY === 0 || now - this.steppedAt < WHEEL_STEP_MS) return 0
    this.steppedAt = now
    return deltaY < 0 ? 1 : -1
  }
}
