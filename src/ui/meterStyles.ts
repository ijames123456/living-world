/** Classes of a native <meter> (S6819); the fill colour is set through its vendor pseudo-elements. */
const METER_BASE =
  'block h-2 w-full appearance-none overflow-hidden rounded bg-track [&::-webkit-meter-bar]:h-2 [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-none [&::-webkit-meter-bar]:bg-track [&::-webkit-meter-optimum-value]:bg-none [&::-webkit-meter-suboptimum-value]:bg-none [&::-webkit-meter-even-less-good-value]:bg-none'
const METER_OK =
  '[&::-webkit-meter-optimum-value]:bg-emerald-500 [&::-webkit-meter-suboptimum-value]:bg-emerald-500 [&::-webkit-meter-even-less-good-value]:bg-emerald-500 [&::-moz-meter-bar]:bg-emerald-500'
const METER_CRITICAL =
  '[&::-webkit-meter-optimum-value]:bg-rose-400 [&::-webkit-meter-suboptimum-value]:bg-rose-400 [&::-webkit-meter-even-less-good-value]:bg-rose-400 [&::-moz-meter-bar]:bg-rose-400'

/**
 * The classes of a need or health meter.
 *
 * @param critical - Whether the value is critical.
 * @returns The class string.
 */
export function meterClass(critical: boolean): string {
  return `${METER_BASE} ${critical ? METER_CRITICAL : METER_OK}`
}
