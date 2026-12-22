/**
 * Code-unit string order, deterministic across locales. Not `localeCompare`.
 * @param a First string.
 * @param b Second string.
 * @returns -1 if `a` sorts before `b`, 1 if after, 0 if they are equal.
 */
export function compareStrings(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}
