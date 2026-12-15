/** Code-unit string order, deterministic across locales. Not `localeCompare`. */
export function compareStrings(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}
