/**
 * The loop of small movements a standing creature goes through, in real time.
 */

/** One stretch of a loop. */
export interface Stretch {
  readonly ms: number
}

/**
 * Gives each creature its own place in the loop, so that a crowd does not move as one.
 *
 * @param id - The creature id.
 * @returns A number of milliseconds, the same every time for the same id.
 */
function phaseOf(id: string): number {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.codePointAt(0)!) % 100_003
  return hash * 1931
}

/**
 * Finds the stretch of a loop that a creature is in.
 *
 * @param loop - The stretches, gone through over and over.
 * @param id - The creature id.
 * @param nowMs - The time.
 * @returns The stretch and how long it has lasted.
 */
export function stretchAt<T extends Stretch>(loop: readonly T[], id: string, nowMs: number): { stretch: T; sinceMs: number } {
  let left = (nowMs + phaseOf(id)) % loop.reduce((sum, { ms }) => sum + ms, 0)
  let index = 0
  while (left >= loop[index]!.ms) left -= loop[index++]!.ms
  return { stretch: loop[index]!, sinceMs: left }
}
