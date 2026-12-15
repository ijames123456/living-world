/** Length of the measuring window. Long enough to smooth out single slow frames. */
const WINDOW_MS = 500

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

  record(due: number, ran: number, elapsedMs: number): void {
    this.due += due
    this.ran += ran
    this.elapsed += elapsedMs
    if (this.elapsed < WINDOW_MS) return
    if (this.due > 0) this.current = this.ran / this.due
    this.due = 0
    this.ran = 0
    this.elapsed = 0
  }

  reset(): void {
    this.due = 0
    this.ran = 0
    this.elapsed = 0
    this.current = null
  }
}
