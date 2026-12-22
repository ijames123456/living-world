/**
 * Formats a number rounded, with a plus sign when positive.
 *
 * @param value - The number to format.
 * @returns For example `+3`, `0` or `-2`.
 */
export function formatSigned(value: number): string {
  const rounded = Math.round(value)
  return rounded > 0 ? `+${rounded}` : String(rounded)
}
