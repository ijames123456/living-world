import { distance, inBounds, toIndex, wrapPos, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Structure, Tile } from '../engine/types'

/**
 * Whether `tile` lies in the square. Squares never straddle the seam of a joined map (D-075).
 *
 * @param area Top-left tile and side of the square.
 * @param tile The tile to look for, in map coordinates.
 * @returns True when the tile is inside the square.
 */
export function contains({ pos, size }: Pick<Structure, 'pos' | 'size'>, tile: TilePos): boolean {
  return tile.x >= pos.x && tile.y >= pos.y && tile.x < pos.x + size && tile.y < pos.y + size
}

/** A square area such as a shelter or a build site. */
type Area = Pick<Structure, 'pos' | 'size'>

/**
 * Adds the tiles of `area`, grown by `margin` on every side, to `blocked` as map indexes.
 *
 * @param blocked Set the map indexes are added to.
 * @param grid Map dimensions and whether its edges join.
 * @param area Top-left tile and side of the square.
 * @param margin Extra tiles on each side. Tiles off a map with hard edges are skipped.
 */
export function blockArea(blocked: Set<number>, grid: GridSize, area: Area, margin: number): void {
  for (let y = area.pos.y - margin; y < area.pos.y + area.size + margin; y++) {
    for (let x = area.pos.x - margin; x < area.pos.x + area.size + margin; x++) {
      const tile = wrapPos(grid, { x, y })
      if (tile) blocked.add(toIndex(grid, tile))
    }
  }
}

/**
 * True when every tile of `area` is on the map, `grass` in `tiles` and not in `blocked`. A site
 * never straddles the seam of a joined map (D-075): its tiles must lie within the raw coordinates.
 *
 * @param grid Map dimensions and whether its edges join.
 * @param tiles One terrain value per tile, indexed like the map; null is unknown and fails.
 * @param blocked Map indexes a site must not cover.
 * @param area Top-left tile and side of the site.
 * @returns True when the site fits.
 */
export function siteFits(
  grid: GridSize,
  tiles: readonly (Tile | null)[],
  blocked: ReadonlySet<number>,
  area: Area,
): boolean {
  for (let y = area.pos.y; y < area.pos.y + area.size; y++) {
    for (let x = area.pos.x; x < area.pos.x + area.size; x++) {
      if (!inBounds(grid, { x, y })) return false
      const index = toIndex(grid, { x, y })
      if (tiles[index] !== 'grass' || blocked.has(index)) return false
    }
  }
  return true
}

/** Where a new shelter may go (T-030b). */
export interface SiteSearch {
  /** Remembered tiles (AI) or the map's tiles (checks); null means unknown. */
  tiles: readonly (Tile | null)[]
  /** Tiles a site must not cover: structures with a margin and bushes. Tree tiles are not grass. */
  blocked: ReadonlySet<number>
  /** Centres of the shelters to build near. */
  anchors: readonly TilePos[]
  /** Side of the square site. */
  size: number
  /** Most tiles from a site centre to its nearest anchor centre. */
  radius: number
  /** A further rule a site must pass, such as the ring of a solid shelter (D-080). */
  fits?: (area: Area) => boolean
}

/**
 * Top-left tiles of every site that fits, nearest anchor first, then by y, then by x. Fixed
 * order and no random draws, so the same memory always gives the same sites. Sites that would
 * cross the seam of a joined map are not listed (D-075).
 *
 * @param grid Map dimensions and whether its edges join.
 * @param search What a site must satisfy and where to look.
 * @returns The top-left tiles, each listed once; empty when nothing fits.
 */
export function buildSites(grid: GridSize, search: SiteSearch): TilePos[] {
  const found = new Map<number, { pos: TilePos; d: number }>()
  for (const anchor of search.anchors) addSitesAround(grid, search, anchor, found)
  return [...found.values()]
    .sort((a, b) => a.d - b.d || a.pos.y - b.pos.y || a.pos.x - b.pos.x)
    .map(({ pos }) => pos)
}

/**
 * Adds to `found`, by top-left index, each fitting site centred within `radius` of `anchor`.
 *
 * @param grid Map dimensions and whether its edges join.
 * @param search What a site must satisfy.
 * @param anchor The anchor whose surroundings are scanned.
 * @param found Sites found so far, added to here; `d` is the distance from the site centre to the
 *   nearest of all anchors.
 */
function addSitesAround(
  grid: GridSize,
  search: SiteSearch,
  anchor: TilePos,
  found: Map<number, { pos: TilePos; d: number }>,
): void {
  const { anchors, size, radius } = search
  const half = Math.floor(size / 2)
  for (let cy = anchor.y - radius; cy <= anchor.y + radius; cy++) {
    for (let cx = anchor.x - radius; cx <= anchor.x + radius; cx++) {
      const centre = wrapPos(grid, { x: cx, y: cy })
      if (!centre) continue
      const pos = { x: centre.x - half, y: centre.y - half }
      if (!inBounds(grid, pos) || found.has(toIndex(grid, pos))) continue
      if (!siteAccepts(grid, search, pos)) continue
      found.set(toIndex(grid, pos), { pos, d: Math.min(...anchors.map((a) => distance(grid, centre, a))) })
    }
  }
}

/**
 * Whether the site at top-left `pos` fits the tiles and passes the extra rule, if any.
 *
 * @param grid Map dimensions and whether its edges join.
 * @param search What a site must satisfy.
 * @param pos Top-left tile of the site.
 * @returns True when the site is acceptable.
 */
function siteAccepts(grid: GridSize, search: SiteSearch, pos: TilePos): boolean {
  const area = { pos, size: search.size }
  return siteFits(grid, search.tiles, search.blocked, area) && (search.fits?.(area) ?? true)
}
