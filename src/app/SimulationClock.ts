export type Speed = 1 | 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256

export const SPEEDS: readonly Speed[] = [1, 2, 4, 8, 16, 32, 64, 128, 256]

const MS_PER_TICK = 1000
/**
 * Stops a long background pause from turning into a burst of ticks. The frame
 * time budget in the store is what protects the UI; this only bounds the loop.
 */
const MAX_TICKS_PER_ADVANCE = 256

/** Turns elapsed real time into a number of simulation ticks (D-017). */
export class SimulationClock {
  paused = false
  speed: Speed = 1
  private accumulated = 0

  /** Progress towards the next tick, 0..1. Rendering interpolates with it. */
  get alpha(): number {
    return this.accumulated / MS_PER_TICK
  }

  /**
   * Adds real time to the clock and says how many ticks are due. Returns 0 while paused; a long gap is capped.
   *
   * @param elapsedMs - Real milliseconds since the last call.
   * @returns The whole number of ticks to run now.
   */
  advance(elapsedMs: number): number {
    if (this.paused) return 0
    this.accumulated += elapsedMs * this.speed
    const ticks = Math.floor(this.accumulated / MS_PER_TICK)
    if (ticks > MAX_TICKS_PER_ADVANCE) {
      this.accumulated = 0
      return MAX_TICKS_PER_ADVANCE
    }
    this.accumulated -= ticks * MS_PER_TICK
    return ticks
  }
}
