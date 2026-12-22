/**
 * Pure maths for drawing a map whose edges join (D-075). No Phaser here, so it can be tested on
 * its own. Lengths are in any one unit (tiles or pixels); `wrap` false gives the plain answers,
 * so a map with hard edges is drawn as before. Folding and the short way round are
 * `wrapAxis` and `axisDelta` of `shared/utils/grid.ts`, which take fractions too.
 */
import { axisDelta, wrapAxis } from '../../shared/utils/grid'

/**
 * The point `alpha` (0..1) of the way from `from` to `to` along one axis: the short way round
 * and folded back onto the map when `wrap`, so a walker stepping across the seam moves one tile
 * instead of sliding across the whole map.
 *
 * @param from - The start coordinate.
 * @param to - The end coordinate.
 * @param alpha - How far along, from 0 to 1.
 * @param length - The length of the map along the axis.
 * @param wrap - Whether the edges join.
 * @returns The coordinate at that point.
 */
export function interpolate(from: number, to: number, alpha: number, length: number, wrap: boolean): number {
  const at = from + axisDelta(from, to, length, wrap) * alpha
  return wrap ? wrapAxis(at, length) : at
}

/**
 * `to` moved next to `from`: the same place, reached by the short way round. For facing.
 *
 * @param from - The point to stay near.
 * @param to - The point to move.
 * @param size - The size of the map.
 * @param wrap - Whether the edges join.
 * @returns The moved point, which may lie off the map.
 */
export function unwrapNear(
  from: { x: number; y: number },
  to: { x: number; y: number },
  size: { width: number; height: number },
  wrap: boolean,
): { x: number; y: number } {
  return {
    x: from.x + axisDelta(from.x, to.x, size.width, wrap),
    y: from.y + axisDelta(from.y, to.y, size.height, wrap),
  }
}

/**
 * Camera offsets, in world lengths, that together cover a view of `view` pixels on a joined
 * map `world` pixels wide whose scroll is folded into 0..world: the view itself (0) and one
 * copy per further world length the view can reach, along one axis.
 *
 * @param view - The width or height of the view in pixels.
 * @param world - The width or height of the map in pixels.
 * @returns The offsets, from 0 up.
 */
export function copyOffsets(view: number, world: number): number[] {
  const count = Math.ceil(view / world) + 1
  return Array.from({ length: count }, (_, i) => i)
}

/**
 * Whether the copy `offset` world lengths along can appear in the view, along one axis. `scroll`
 * and `view` are the camera's scroll and width; zoom narrows what it shows about its centre.
 * `margin` is how far a drawing may reach past its copy's edges.
 *
 * @param offset - Which copy, in world lengths.
 * @param scroll - The scroll of the camera.
 * @param view - The width or height of the camera.
 * @param zoom - The zoom of the camera.
 * @param world - The width or height of the map in pixels.
 * @param margin - How far a drawing may reach past its copy.
 * @returns True when the copy can be seen.
 */
export function copyInView(
  offset: number,
  scroll: number,
  view: number,
  zoom: number,
  world: number,
  margin: number,
): boolean {
  const shown = view / zoom
  const start = scroll + (view - shown) / 2
  return start + shown > offset * world - margin && start < (offset + 1) * world + margin
}

/**
 * Straight-line distance between two points, the short way round when `wrap`.
 *
 * @param a - The first point.
 * @param b - The second point.
 * @param size - The size of the map.
 * @param wrap - Whether the edges join.
 * @returns The distance.
 */
export function wrappedDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
  size: { width: number; height: number },
  wrap: boolean,
): number {
  return Math.hypot(axisDelta(a.x, b.x, size.width, wrap), axisDelta(a.y, b.y, size.height, wrap))
}
