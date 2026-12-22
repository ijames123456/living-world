import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import {
  distance,
  distanceSquared,
  inBounds,
  neighbors4,
  toIndex,
  wrapAxis,
  wrapPos,
  type GridSize,
  type TilePos,
} from '../../shared/utils/grid'
import type { SimConfig } from '../engine/config'
import type { Structure, Tile, TileMap } from '../engine/types'
import { bushCanClear, clearRound } from './bushes'
import { clearArea } from './terrain'

const ATTEMPTS = 500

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

/** Where `sampleTile` draws from: a square of half-width `range` around `centre`. */
interface SampleArea {
  centre: TilePos
  range: number
}

/**
 * Picks a random tile at least `edge` tiles from the border, inside `area` if
 * given. Returns the first candidate with a non-negative score, otherwise the
 * best one seen. A joined map (D-075) has no border: `edge` is ignored and `area` may run
 * across the seam.
 *
 * @param rng Random stream, advanced by two draws per candidate, up to `ATTEMPTS` candidates.
 * @param map The map sampled, not changed.
 * @param edge Tiles to keep from the border of a map with hard edges.
 * @param score Rates a candidate; zero or more accepts it.
 * @param area Square to sample in; the whole map when absent.
 * @returns The chosen tile.
 */
function sampleTile(
  rng: RngState,
  map: TileMap,
  edge: number,
  score: (pos: TilePos) => number,
  area?: SampleArea,
): TilePos {
  if (map.wrap) return sampleWrapped(rng, map, score, area)
  /**
   * Lowest coordinate to draw on one axis.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @returns The lower bound, at least `edge`.
   */
  const low = (c: number) => Math.max(edge, area ? c - area.range : edge)
  /**
   * Highest coordinate to draw on one axis.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @param size Tiles along that axis.
   * @returns The upper bound, at most `size - 1 - edge`.
   */
  const high = (c: number, size: number) =>
    Math.min(size - 1 - edge, area ? c + area.range : size - 1 - edge)
  const x0 = low(area?.centre.x ?? 0)
  const x1 = high(area?.centre.x ?? 0, map.width)
  const y0 = low(area?.centre.y ?? 0)
  const y1 = high(area?.centre.y ?? 0, map.height)
  let best: TilePos = { x: x0, y: y0 }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = { x: nextInt(rng, x0, x1), y: nextInt(rng, y0, y1) }
    const value = score(pos)
    if (value >= 0) return pos
    if (value > bestScore) {
      best = pos
      bestScore = value
    }
  }
  return best
}

/**
 * `sampleTile` on a joined map: the same draws, folded back onto the map.
 *
 * @param rng Random stream, advanced by two draws per candidate, up to `ATTEMPTS` candidates.
 * @param map A map whose edges join, not changed.
 * @param score Rates a candidate; zero or more accepts it.
 * @param area Square to sample in; the whole map when absent.
 * @returns The first accepted tile, else the best one seen.
 */
function sampleWrapped(rng: RngState, map: TileMap, score: (pos: TilePos) => number, area?: SampleArea): TilePos {
  /**
   * The raw range to draw on one axis; it may run past the map edges.
   * @param c Centre of `area` on that axis, unused without an `area`.
   * @param size Tiles along that axis.
   * @returns The lowest and highest coordinate.
   */
  const span = (c: number, size: number) =>
    area ? { low: c - area.range, high: c + area.range } : { low: 0, high: size - 1 }
  const xs = span(area?.centre.x ?? 0, map.width)
  const ys = span(area?.centre.y ?? 0, map.height)
  /**
   * Draws one candidate, taking two values from `rng`.
   * @returns The candidate, folded onto the map.
   */
  const draw = (): TilePos => ({
    x: wrapAxis(nextInt(rng, xs.low, xs.high), map.width),
    y: wrapAxis(nextInt(rng, ys.low, ys.high), map.height),
  })
  let best: TilePos = { x: wrapAxis(xs.low, map.width), y: wrapAxis(ys.low, map.height) }
  let bestScore = -Infinity
  for (let i = 0; i < ATTEMPTS; i++) {
    const pos = draw()
    const value = score(pos)
    if (value >= 0) return pos
    if (value > bestScore) {
      best = pos
      bestScore = value
    }
  }
  return best
}

/**
 * Places the shelter near the middle and clears room around it. Returns its centre.
 *
 * @param rng Random stream, advanced by two draws.
 * @param map The tile map; a square round the centre is turned to grass.
 * @param config The sim config, read for `shelterSize`.
 * @returns The shelter's centre tile.
 */
export function placeShelter(rng: RngState, map: TileMap, config: SimConfig): TilePos {
  const half = Math.floor(map.width / 2)
  const centre = { x: half + nextInt(rng, -6, 6), y: half + nextInt(rng, -6, 6) }
  clearArea(map, centre, Math.floor(config.shelterSize / 2) + 2)
  return centre
}

export interface Lake {
  centre: TilePos
  water: TilePos[]
}

/**
 * Digs irregular lakes with a walkable shore. The first `nearCount` lie within
 * reach of the shelter so that humans can find water in time (D-031); the
 * others are spread over the map. `shelter` is the starting shelter's centre, or the map
 * centre in a world without one (`worldAnchor`, T-030c).
 *
 * @param rng Random stream, advanced by the centre draws and the shore shape of every lake.
 * @param map The tile map, on which water and shore are written.
 * @param config The sim config, read for `lake`.
 * @param shelter The tile the distances are measured from.
 * @returns The lakes in the order they were dug.
 */
export function placeLakes(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
): Lake[] {
  const { count, nearCount, radius, minShelterDistance, maxShelterDistance, minSpacing } =
    config.lake
  const lakes: Lake[] = []
  for (let i = 0; i < count; i++) {
    const near = i < nearCount
    const centre = sampleTile(
      rng,
      map,
      radius + 2,
      (pos) => {
        const d = distance(map, pos, shelter)
        return Math.min(
          d - minShelterDistance,
          near ? maxShelterDistance - d : Infinity,
          ...lakes.map((other) => distance(map, pos, other.centre) - minSpacing),
        )
      },
      near ? { centre: shelter, range: maxShelterDistance } : undefined,
    )
    lakes.push({ centre, water: digLake(rng, map, centre, radius) })
  }
  return lakes
}

/**
 * Digs one irregular lake round `centre` and lays a walkable shore. Returns its water tiles.
 *
 * @param rng Random stream, advanced by one draw per tile of the square of half-width `radius`.
 * @param map The tile map; the lake becomes water and its other orthogonal neighbours grass.
 * @param centre Middle of the lake.
 * @param radius Largest distance of a water tile from the centre.
 * @returns The water tiles.
 */
function digLake(rng: RngState, map: TileMap, centre: TilePos, radius: number): TilePos[] {
  const water: TilePos[] = []
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const limit = radius - nextFloat(rng) * 1.5
      const pos = wrapPos(map, { x: centre.x + dx, y: centre.y + dy })
      if (dx * dx + dy * dy <= limit * limit && pos) water.push(pos)
    }
  }
  for (const pos of water) map.tiles[toIndex(map, pos)] = 'water'
  for (const pos of water) {
    for (const next of neighbors4(map, pos)) {
      const index = toIndex(map, next)
      if (map.tiles[index] !== 'water') map.tiles[index] = 'grass'
    }
  }
  return water
}

/**
 * Walkable tiles next to the lake, in map order.
 *
 * @param map The tile map, not changed.
 * @param lake The lake whose water tiles are walked round.
 * @returns The grass tiles orthogonally next to the water, each listed once.
 */
export function shoreOf(map: TileMap, lake: Lake): TilePos[] {
  const shore = new Map<number, TilePos>()
  for (const pos of lake.water) {
    for (const next of neighbors4(map, pos)) {
      const index = toIndex(map, next)
      if (map.tiles[index] === 'grass') shore.set(index, next)
    }
  }
  return [...shore.entries()].sort(([a], [b]) => a - b).map(([, pos]) => pos)
}

/**
 * Clears food groves and returns the bush positions of each. The first
 * `nearCount` lie within reach of the shelter (or the map centre without one, T-030c); the
 * others are spread over the map. With `keepClear` (solid bushes, D-082) a bush goes only where
 * `bushCanClear`, never beside another bush and never on a tile in `keepClear`, and the trees
 * and rock round it are cleared; a grove may then hold fewer bushes than were drawn for it.
 *
 * @param rng Random stream, advanced by the centres, bush counts and bush tiles.
 * @param map The tile map; grove squares are cleared to grass, bush tiles are not stamped.
 * @param config The sim config, read for `groves` and `lake.radius`.
 * @param shelter The tile the distances are measured from.
 * @param lakes Lake centres.
 * @param keepClear Map indexes that take no bush; the set is copied, not changed.
 * @returns One list of bush positions per grove, in placement order.
 */
export function placeGroves(
  rng: RngState,
  map: TileMap,
  config: SimConfig,
  shelter: TilePos,
  lakes: TilePos[],
  keepClear?: ReadonlySet<number>,
): TilePos[][] {
  const { count, nearCount, radius, minBushes, maxBushes } = config.groves
  const centres: TilePos[] = []
  const groves: TilePos[][] = []
  const closed = keepClear && new Set(keepClear)
  for (let i = 0; i < count; i++) {
    const centre = groveCentre(rng, map, config, { shelter, lakes, centres, near: i < nearCount })
    centres.push(centre)

    const free = clearGrove(map, centre, radius)
    const bushes: TilePos[] = []
    const wanted = nextInt(rng, minBushes, maxBushes)
    if (closed) pickApart(rng, map, free, wanted, closed, bushes)
    else drawBushes(rng, free, wanted, bushes)
    groves.push(bushes)
  }
  return groves
}

/** What a new grove centre must keep its distance from. */
interface GroveSite {
  /** The shelter tile, or the map centre without one. */
  shelter: TilePos
  /** Lake centres. */
  lakes: TilePos[]
  /** Centres of the groves placed so far. */
  centres: TilePos[]
  /** True for a grove that must lie within reach of `shelter`. */
  near: boolean
}

/**
 * Draws the centre of the next grove: far enough from the shelter, the lakes and the other
 * groves, and for a near grove within `maxNearDistance` of the shelter.
 *
 * @param rng - The world random stream.
 * @param map - The tile map.
 * @param config - The sim config, read for `groves` and `lake.radius`.
 * @param site - What the centre must keep its distance from.
 * @returns The chosen centre tile.
 */
function groveCentre(rng: RngState, map: TileMap, config: SimConfig, site: GroveSite): TilePos {
  const { maxNearDistance, radius, minShelterDistance, minSpacing } = config.groves
  const { shelter, lakes, centres, near } = site
  const minLakeDistance = config.lake.radius + radius + 2
  return sampleTile(
    rng,
    map,
    radius + 1,
    (pos) => {
      const d = distance(map, pos, shelter)
      return Math.min(
        d - minShelterDistance,
        near ? maxNearDistance - d : Infinity,
        ...lakes.map((lake) => distance(map, pos, lake) - minLakeDistance),
        ...centres.map((other) => distance(map, pos, other) - minSpacing),
      )
    },
    near ? { centre: shelter, range: maxNearDistance } : undefined,
  )
}

/**
 * Turns every non-water tile in the square of half-width `radius` round `centre` to grass. Returns those tiles.
 *
 * @param map The tile map, on which the square of half-width `radius` is cleared.
 * @param centre Middle of the grove.
 * @param radius Tiles from the centre to each side of the square.
 * @returns The cleared tiles, row by row.
 */
function clearGrove(map: TileMap, centre: TilePos, radius: number): TilePos[] {
  const free: TilePos[] = []
  for (let y = centre.y - radius; y <= centre.y + radius; y++) {
    for (let x = centre.x - radius; x <= centre.x + radius; x++) {
      // Never null: on a map with edges a grove keeps `radius + 1` tiles from them.
      const tile = wrapPos(map, { x, y })!
      const index = toIndex(map, tile)
      if (map.tiles[index] === 'water') continue
      map.tiles[index] = 'grass'
      free.push(tile)
    }
  }
  return free
}

/**
 * Moves up to `wanted` tiles drawn from `free` into `bushes`.
 *
 * @param rng Random stream, advanced by one draw per bush.
 * @param free Candidate tiles; each drawn tile is removed from it.
 * @param wanted Length `bushes` should reach.
 * @param bushes List the drawn tiles are appended to.
 */
function drawBushes(rng: RngState, free: TilePos[], wanted: number, bushes: TilePos[]): void {
  while (bushes.length < wanted && free.length > 0) {
    bushes.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
}

/**
 * Draws up to `wanted` solid bushes from `free` into `bushes` (D-082). Each closes its own tile
 * and the eight round it in `closed`, for this grove and the later ones.
 *
 * @param rng Random stream, advanced by one draw per bush.
 * @param map The tile map; the ring round each drawn bush is turned to grass.
 * @param free Candidate tiles, not changed.
 * @param wanted Length `bushes` should reach.
 * @param closed Map indexes that take no bush, added to here.
 * @param bushes List the drawn tiles are appended to.
 */
function pickApart(
  rng: RngState,
  map: TileMap,
  free: readonly TilePos[],
  wanted: number,
  closed: Set<number>,
  bushes: TilePos[],
): void {
  /**
   * Whether `pos` is not closed and a solid bush can be cleared there.
   * @param pos Candidate tile.
   * @returns True when a bush may go there.
   */
  const open = (pos: TilePos) => !closed.has(toIndex(map, pos)) && bushCanClear(map, pos)
  let left = free.filter(open)
  while (bushes.length < wanted && left.length > 0) {
    const bush = left[nextInt(rng, 0, left.length - 1)]!
    bushes.push(bush)
    clearRound(map, bush)
    blockArea(closed, map, { pos: bush, size: 1 }, 1)
    left = left.filter(open)
  }
}

/**
 * Grass tiles within `reach` of the shelter centre that are outside the shelter, on the map and
 * free of bushes. Water, trees, rocks and bushes are skipped so a grown ring never spawns there.
 *
 * @param map The tile map, not changed.
 * @param shelter Centre of the shelter.
 * @param inner Chebyshev distance from the centre that is left out.
 * @param reach Tiles from the centre to each side of the square searched.
 * @param bushes Map indexes of bushes.
 * @returns The tiles, row by row.
 */
function spawnTiles(
  map: TileMap,
  shelter: TilePos,
  inner: number,
  reach: number,
  bushes: ReadonlySet<number>,
): TilePos[] {
  const tiles: TilePos[] = []
  // A ring wider than a joined map (D-075) meets itself; each tile counts once.
  const seen = new Set<number>()
  for (let y = shelter.y - reach; y <= shelter.y + reach; y++) {
    for (let x = shelter.x - reach; x <= shelter.x + reach; x++) {
      const tile = wrapPos(map, { x, y })
      if (!tile || distance(map, tile, shelter) <= inner) continue
      const index = toIndex(map, tile)
      if (map.tiles[index] !== 'grass' || bushes.has(index) || seen.has(index)) continue
      seen.add(index)
      tiles.push(tile)
    }
  }
  return tiles
}

/**
 * The map centre: the base for lakes, groves and reachability in a world with no
 * starting shelter (T-030c, D-063). It draws no random number.
 *
 * @param grid Map dimensions.
 * @returns The middle tile.
 */
export function worldAnchor(grid: GridSize): TilePos {
  return { x: Math.floor(grid.width / 2), y: Math.floor(grid.height / 2) }
}

/**
 * Picks `count` distinct spawn tiles together at a random place on the map (D-065): grass that
 * `reached` marks (the one region that holds the water and food, see `ensureReachable`) and
 * that is not in `blocked`. The first tile is drawn from the whole map; the others lie within
 * `radius` of it, and the circle grows only while it holds too few tiles. Candidates are taken
 * in map order and drawn from `rng`, so the same seed always gives the same tiles in the same
 * order. Returns fewer if too few fit on the map.
 *
 * @param rng Random stream, advanced by one draw per spawn returned.
 * @param map The tile map, not changed.
 * @param reached Flags by tile index of the region the spawns must lie in.
 * @param blocked Map indexes that take no spawn.
 * @param count Number of spawns wanted.
 * @param radius First circle tried round the first spawn.
 * @returns The spawn tiles.
 */
export function placeSpawnCluster(
  rng: RngState,
  map: TileMap,
  reached: readonly boolean[],
  blocked: ReadonlySet<number>,
  { count, radius }: { count: number; radius: number },
): TilePos[] {
  const free: TilePos[] = []
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const index = toIndex(map, { x, y })
      if (reached[index] && map.tiles[index] === 'grass' && !blocked.has(index)) free.push({ x, y })
    }
  }
  if (count <= 0 || free.length === 0) return []
  const [first] = free.splice(nextInt(rng, 0, free.length - 1), 1)
  const spawns = [first!]
  const wanted = Math.min(count - 1, free.length)
  // A circle, as vision is in `perceive`.
  /**
   * The free tiles no farther than `reach` from the first spawn, in a straight line.
   * @param reach Radius of the circle.
   * @returns A new list of those tiles.
   */
  const within = (reach: number) => free.filter((pos) => distanceSquared(map, pos, first!) <= reach * reach)
  let reach = radius
  let near = within(reach)
  while (near.length < wanted) {
    reach++
    near = within(reach)
  }
  while (spawns.length < count && near.length > 0) {
    spawns.push(...near.splice(nextInt(rng, 0, near.length - 1), 1))
  }
  return spawns
}

/**
 * Picks distinct spawn tiles in the cleared ring just outside the shelter.
 *
 * @param rng Random stream, advanced by one draw per spawn returned.
 * @param config The sim config, read for `shelterSize`, `humanCount` and `mapSize`.
 * @param map The tile map, not changed.
 * @param shelter Centre of the shelter.
 * @param bushPositions Bush tiles, which take no spawn.
 * @returns Up to `humanCount` tiles; fewer if the widest ring tried holds fewer.
 */
export function placeSpawns(
  rng: RngState,
  config: SimConfig,
  map: TileMap,
  shelter: TilePos,
  bushPositions: TilePos[],
): TilePos[] {
  const inner = Math.floor(config.shelterSize / 2)
  const bushes = new Set(bushPositions.map((pos) => toIndex(map, pos)))
  // The ring grows only when it holds too few tiles, so small groups spawn as before.
  let reach = inner + 2
  let free = spawnTiles(map, shelter, inner, reach, bushes)
  while (free.length < config.humanCount && reach < config.mapSize) {
    reach++
    free = spawnTiles(map, shelter, inner, reach, bushes)
  }
  const spawns: TilePos[] = []
  while (spawns.length < config.humanCount && free.length > 0) {
    spawns.push(...free.splice(nextInt(rng, 0, free.length - 1), 1))
  }
  return spawns
}
