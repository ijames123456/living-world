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
 */
export function interpolate(from: number, to: number, alpha: number, length: number, wrap: boolean): number {
  const at = from + axisDelta(from, to, length, wrap) * alpha
  return wrap ? wrapAxis(at, length) : at
}

/** `to` moved next to `from`: the same place, reached by the short way round. For facing. */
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
 */
export function copyOffsets(view: number, world: number): number[] {
  const count = Math.ceil(view / world) + 1
  return Array.from({ length: count }, (_, i) => i)
}

/**
 * Whether the copy `offset` world lengths along can appear in the view, along one axis. `scroll`
 * and `view` are the camera's scroll and width; zoom narrows what it shows about its centre.
 * `margin` is how far a drawing may reach past its copy's edges.
 */
export function copyInView(
  offset: number,
  { scroll, view, zoom }: { scroll: number; view: number; zoom: number },
  world: number,
  margin: number,
): boolean {
  const shown = view / zoom
  const start = scroll + (view - shown) / 2
  return start + shown > offset * world - margin && start < (offset + 1) * world + margin
}

/** Straight-line distance between two points, the short way round when `wrap`. */
export function wrappedDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
  size: { width: number; height: number },
  wrap: boolean,
): number {
  return Math.hypot(axisDelta(a.x, b.x, size.width, wrap), axisDelta(a.y, b.y, size.height, wrap))
}
