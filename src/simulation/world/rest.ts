/** When an animal lies down (D-113): a fixed cycle, read from the tick and the id. Nothing is stored. */
import { deriveSeed } from '../../shared/rng/rng'
import type { RestConfig } from '../engine/config'

/**
 * Tells whether the animal is in the resting part of its cycle. No random draw.
 *
 * @param world - The world, read for `seed` and `tick`.
 * @param id - The animal; each one has its own shift.
 * @param rest - The cycle, or undefined when the animals never lie down.
 * @returns True for `restTicks` of every `periodTicks`.
 */
export function isResting({ seed, tick }: Readonly<{ seed: number; tick: number }>, id: string, rest: RestConfig | undefined): boolean {
  if (!rest) return false
  const shift = deriveSeed(seed, `rest:${id}`) % rest.periodTicks
  return (tick + shift) % rest.periodTicks < rest.restTicks
}
