/** Length of the measuring window. Long enough to smooth out single slow frames. */
const WINDOW_MS = 500
/**
 * A frame longer than this is a gap (hidden tab, stall), not steady-state speed.
 * The clock caps what is due for such a frame, so counting it would skew the ratio.
 */
const MAX_FRAME_MS = 250

/**
 * Tracks how many of the ticks the clock asked for actually ran. At 1.0 the
 * world keeps up with the chosen speed; below that the frame budget dropped ticks.
 * Counting ticks, not time, keeps it exact at low speeds where a frame has 0 or 1 tick.
 */
export class RunRatio {
  private due = 0
  private ran = 0
  private elapsed = 0
  private current: number | null = null

  /** Ran ticks divided by due ticks over the last full window, or null before one finishes. */
  get ratio(): number | null {
    return this.current
  }

  /**
   * Adds one frame. Returns true when `ratio` changed, so the caller can publish it.
   * A gap frame drops the old ratio (it no longer describes the present). A window in
   * which no tick was due keeps the old ratio: at low speed that is normal, not a change.
   *
   * @param due - Ticks the clock asked for in this frame.
   * @param ran - Ticks that actually ran.
   * @param elapsedMs - Length of the frame in milliseconds.
   * @returns True when `ratio` changed.
   */
  record(due: number, ran: number, elapsedMs: number): boolean {
    const before = this.current
    if (elapsedMs > MAX_FRAME_MS) {
      this.reset()
      return before !== null
    }
    this.due += due
    this.ran += ran
    this.elapsed += elapsedMs
    if (this.elapsed < WINDOW_MS) return false
    if (this.due > 0) this.current = this.ran / this.due
    this.due = 0
    this.ran = 0
    this.elapsed = 0
    return this.current !== before
  }

  /**
   * Forgets the measured ratio and the current window.
   */
  reset(): void {
    this.due = 0
    this.ran = 0
    this.elapsed = 0
    this.current = null
  }
}
