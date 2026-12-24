/** Building a shelter and, when shelters are solid, raising its walls. */
import { distance, toIndex, type TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { rememberBuildFailure, rememberShelterTiles } from '../../memory/memory'
import { listAnimals, listHumans, listWolves } from '../../selectors'
import { invalidateBaseRegion } from '../../world/base'
import { entryOf, ringFits, ringOf, stampShelter } from '../../world/shelters'
import { blockArea, contains, siteFits } from '../../world/structures'
import { hasSolidShelters } from '../config'
import type { Human, SimEvent, Structure, TileMap, WorldState } from '../types'

/**
 * Whether a shelter can be built on `site` now (T-030b): the world has fewer than
 * `maxShelters`, the builder carries the wood and stands on the site, and every site tile is
 * grass clear of other structures (with a one-tile gap) and bushes. A solid shelter (D-080) is
 * built from its entry tile, and its ring must be grass with no bush on the entry tile.
 *
 * @param world - The world to check against.
 * @param human - The builder.
 * @param site - Top-left tile of the site.
 * @returns True when the shelter may be built.
 */
function canBuild(world: WorldState, human: Human, site: TilePos): boolean {
  const { config, map } = world
  const area = { pos: site, size: config.shelterSize }
  const structures = Object.values(world.structures)
  if (structures.length >= config.maxShelters) return false
  if (human.inventory.wood < config.actions.buildWoodCost || !atWorkTile(world, human, area)) return false
  const blocked = new Set<number>()
  for (const structure of structures) blockArea(blocked, map, structure, 1)
  const bushes = new Set<number>()
  for (const resource of Object.values(world.resources)) {
    if (resource.kind !== 'food') continue
    if (contains(area, resource.pos)) return false
    bushes.add(toIndex(map, resource.pos))
  }
  if (!siteFits(map, map.tiles, blocked, area)) return false
  return !hasSolidShelters(config) || ringFits(map, map.tiles, bushes, area)
}

/**
 * The builder stands on the site, or on its entry tile when shelters are solid (D-080).
 *
 * @param world - The world to read.
 * @param human - The builder.
 * @param area - The site.
 * @returns True when the builder is in place.
 */
function atWorkTile(world: WorldState, human: Human, area: Pick<Structure, 'pos' | 'size'>): boolean {
  if (!hasSolidShelters(world.config)) return contains(area, human.position)
  const entry = entryOf(world.map, area)
  return entry?.x === human.position.x && entry.y === human.position.y
}

/**
 * Works on the site; after `buildWorkTicks` spends the wood and adds the shelter (T-030b).
 * The builder knows the new shelter at once; others learn it by seeing it. A site that no
 * longer fits, a world already at `maxShelters`, too little wood or a builder off its work tile ends
 * the activity with nothing built; the builder remembers the failure and the site (`rememberBuildFailure`).
 *
 * @param world - The world; it may gain a shelter and use an id.
 * @param human - The builder; its inventory, memory and activity change.
 * @param events - Receives `structure.built`.
 */
export function workBuild(world: WorldState, human: Human, events: SimEvent[]): void {
  const { activity, inventory, memory } = human
  const { config, tick } = world
  const site = activity.target!
  if (!canBuild(world, human, site)) {
    rememberBuildFailure(memory, site, tick)
    human.activity = idle(tick)
    return
  }
  activity.workTicks += 1
  if (activity.workTicks < config.actions.buildWorkTicks) return
  inventory.wood -= config.actions.buildWoodCost
  const id = `shelter-${world.nextId++}`
  const pos = { ...site }
  const shelter: Structure = { id, kind: 'shelter', pos, size: config.shelterSize, builderId: human.id, level: 0 }
  world.structures[id] = shelter
  memory.places[id] = { kind: 'shelter', pos: { ...pos }, size: config.shelterSize, lastSeenTick: tick }
  if (hasSolidShelters(config)) raiseWalls(world, human, shelter)
  events.push({ tick, type: 'structure.built', actors: [human.id], data: { structureId: id, pos: { ...pos } } })
  human.activity = idle(tick)
}

/**
 * Makes a finished shelter solid (D-080): its tiles become `structure` on the map and in the
 * builder's memory, and every human, deer and wolf standing on it is moved off.
 *
 * @param world - The world; its map and positions change.
 * @param builder - The builder, whose memory is updated.
 * @param shelter - The new shelter.
 */
function raiseWalls(world: WorldState, builder: Human, shelter: Structure): void {
  stampShelter(world.map, shelter)
  invalidateBaseRegion(world.map)
  rememberShelterTiles(builder.memory, world.map, shelter)
  moveOffFootprint(world, shelter)
}

/**
 * Moves humans, then deer, then wolves, each in id order, from the shelter's tiles to the nearest
 * ring tile not yet taken, ties in ring order; the entry tile is used last. A human that was
 * walking stops and decides again; one that was working on the spot goes on. Wolves come last and
 * count as taken only for each other and those already moved, so they change no human or deer
 * position. Building needs a ring of grass, so every ring tile is grass and on the map.
 *
 * @param world - The world; positions and activities change.
 * @param shelter - The new shelter.
 */
function moveOffFootprint(world: WorldState, shelter: Structure): void {
  const { map, tick } = world
  const taken = new Set<number>()
  for (const human of listHumans(world)) taken.add(toIndex(map, human.position))
  for (const animal of listAnimals(world)) taken.add(toIndex(map, animal.pos))
  const place = ringPlacer(map, shelter, taken)
  for (const human of listHumans(world)) {
    if (!contains(shelter, human.position)) continue
    human.position = place(human.position)
    if (human.activity.path.length > 0) human.activity = idle(tick)
  }
  for (const animal of listAnimals(world)) {
    if (contains(shelter, animal.pos)) animal.pos = place(animal.pos)
  }
  const wolves = listWolves(world)
  for (const wolf of wolves) taken.add(toIndex(map, wolf.pos))
  for (const wolf of wolves) {
    if (contains(shelter, wolf.pos)) wolf.pos = place(wolf.pos)
  }
}

/**
 * Hands out the ring tiles around a shelter, the entry tile last.
 *
 * @param map - The tile map.
 * @param shelter - The new shelter.
 * @param taken - Tile indexes already in use; each tile handed out is added.
 * @returns A function from where the one moved stands to its new position.
 */
function ringPlacer(map: TileMap, shelter: Structure, taken: Set<number>): (from: TilePos) => TilePos {
  const entry = entryOf(map, shelter)
  const ring = ringOf(map, shelter).filter((tile): tile is TilePos => tile !== null)
  const doorLast = [
    ...ring.filter((tile) => tile.x !== entry?.x || tile.y !== entry.y),
    ...ring.filter((tile) => tile.x === entry?.x && tile.y === entry.y),
  ]
  /**
   * Takes a ring tile; once all are taken, tiles are shared.
   *
   * @param from - Where the one moved stands.
   * @returns The new position.
   */
  return (from) => {
    const free = doorLast.filter((tile) => !taken.has(toIndex(map, tile)))
    const options = free.length > 0 ? free : doorLast
    // Strictly nearer wins, so a tie keeps the earlier tile.
    const to = options.reduce(
      (best, tile) => (distance(map, from, tile) < distance(map, from, best) ? tile : best),
      options[0]!,
    )
    taken.add(toIndex(map, to))
    return { ...to }
  }
}
