/**
 * Wood trees had ids `tree-N` (D-061, superseded by D-073); `found_empty` names the place by id
 * only. Kept so entries from before D-073 still read right.
 *
 * @param placeId - The id of the place, if the event names one.
 * @returns True when the place was a wood tree.
 */
export function isTreeId(placeId: string | undefined): boolean {
  return placeId?.startsWith('tree-') ?? false
}
