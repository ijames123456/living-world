

/**
 * Tells whether a value is a non-null object that is not an array.
 *
 * @param value - The value to test.
 * @returns True for a plain record-like object.
 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
