import { axisDelta, distanceSquared, indexAt, toIndex, type GridSize, type TilePos } from '../../shared/utils/grid'
import type { Activity, Animal, Human, ResourceNode, Structure, Tile, WorldState } from '../engine/types'
import { listAnimals, listHumans, listResources, listStructures } from '../selectors'
import { hasExclusiveSpots } from '../engine/config'
import { isInside } from '../world/shelters'
import { holdsSpot } from '../world/workSpots'

/** What one human sees this tick. */
export interface Percepts {
  tiles: { index: number; tile: Tile }[]
  food: { id: string; pos: TilePos; amount: number }[]
  shelters: { id: string; pos: TilePos; size: number }[]
  /** Others' activity is visible: what they do and whom they are with. */
  humans: SeenHuman[]
  /** Deer in view (T-031d); absent in a world without animals. */
  animals?: { id: string; pos: TilePos }[]
}

export interface SeenHuman {
  id: string
  pos: TilePos
  activity: Activity['kind']
  targetId: string | null
  /** Looks hungry: hunger is low and it carries no food. Only set while food sharing is on (D-069). */
  hungry?: boolean
  /**
   * Works on its tile, so nobody else may work there (D-080). Only set while one human per work
   * tile is on (`exclusiveSpots`).
   */
  busy?: boolean
}

/** The world's things in id order, listed once for every human that perceives this tick. */
export interface Visible {
  resources: ResourceNode[]
  structures: Structure[]
  humans: Human[]
  /** Absent in a world without animals. */
  animals?: Animal[]
}

/**
 * Lists everything in the world that can be seen, so it is done once for all viewers.
 * @param world World state to read.
 * @returns Resources, structures, humans and, if the world has them, animals.
 */
export function listVisible(world: WorldState): Visible {
  return {
    resources: listResources(world),
    structures: listStructures(world),
    humans: listHumans(world),
    ...(world.animals ? { animals: listAnimals(world) } : {}),
  }
}

type IsVisible = (pos: TilePos) => boolean

/**
 * The map tiles a viewer sees within its vision circle.
 * @param map World map.
 * @param center The tile the viewer stands on.
 * @param radius Vision radius in tiles.
 * @param visible Whether a map position is in view; used only on a map with hard edges.
 * @returns Each seen tile with its map index, row by row.
 */
function seeTiles(map: WorldState['map'], center: TilePos, radius: number, visible: IsVisible): Percepts['tiles'] {
  if (map.wrap) return seeTilesWrapped(map, center, radius)
  const tiles: Percepts['tiles'] = []
  const { x: cx, y: cy } = center
  for (let y = Math.max(0, cy - radius); y <= Math.min(map.height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(map.width - 1, cx + radius); x++) {
      if (!visible({ x, y })) continue
      const index = toIndex(map, { x, y })
      tiles.push({ index, tile: map.tiles[index]! })
    }
  }
  return tiles
}

/**
 * `seeTiles` where the view goes on across the joined edges (D-075), row by row from the top.
 * A tile would be listed twice on a map no wider than `2 * radius`; `validateWrap` rejects such a config.
 * @param map World map with joined edges.
 * @param center The tile the viewer stands on.
 * @param radius Vision radius in tiles.
 * @returns Each seen tile with its map index.
 */
function seeTilesWrapped(map: WorldState['map'], center: TilePos, radius: number): Percepts['tiles'] {
  const tiles: Percepts['tiles'] = []
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue
      const index = indexAt(map, center.x + dx, center.y + dy)
      tiles.push({ index, tile: map.tiles[index]! })
    }
  }
  return tiles
}

/**
 * Bushes in view. Water and trees are seen as tiles, not as resources; how much wood a tree
 * holds cannot be seen (D-073).
 * @param resources All resources in the world.
 * @param visible Whether a map position is in view.
 * @returns A copy of the data of each food bush in view.
 */
function seeFood(resources: ResourceNode[], visible: IsVisible): Percepts['food'] {
  const food: Percepts['food'] = []
  for (const resource of resources) {
    if (resource.kind !== 'food' || !visible(resource.pos)) continue
    food.push({ id: resource.id, pos: { ...resource.pos }, amount: resource.amount })
  }
  return food
}

/**
 * The tile of the square at `pos` nearest to `center`, the short way round on a joined map.
 * @param grid Map dimensions and whether its edges join.
 * @param center The tile the viewer stands on.
 * @param pos Top-left tile of the square.
 * @param size Side length of the square in tiles.
 * @returns The nearest tile of the square.
 */
function nearestTile(grid: GridSize, center: TilePos, pos: TilePos, size: number): TilePos {
  /**
   * Limits an offset to the tiles of the square.
   * @param offset Offset from the top-left tile along one axis.
   * @returns The offset held within 0 to `size` - 1.
   */
  const clamp = (offset: number) => Math.min(Math.max(offset, 0), size - 1)
  return {
    x: pos.x + clamp(axisDelta(pos.x, center.x, grid.width, grid.wrap)),
    y: pos.y + clamp(axisDelta(pos.y, center.y, grid.height, grid.wrap)),
  }
}

/**
 * A shelter is in view when its tile nearest to the human is.
 * @param grid Map dimensions and whether its edges join.
 * @param structures All shelters in the world.
 * @param center The tile the viewer stands on.
 * @param visible Whether a map position is in view.
 * @returns Id, top-left tile and size of each shelter in view.
 */
function seeShelters(
  grid: GridSize,
  structures: Structure[],
  center: TilePos,
  visible: IsVisible,
): Percepts['shelters'] {
  const shelters: Percepts['shelters'] = []
  for (const { id, pos, size } of structures) {
    const nearest = nearestTile(grid, center, pos, size)
    if (visible(nearest)) shelters.push({ id, pos: { ...pos }, size })
  }
  return shelters
}

/**
 * Whether a human looks hungry to others: hunger is low and it carries no food.
 * @param human The human being looked at.
 * @param sharing Food sharing settings.
 * @returns False whenever sharing is off.
 */
function looksHungry(human: Human, sharing: WorldState['config']['social']['sharing']): boolean {
  return sharing.enabled && human.inventory.food === 0 && human.needs.hunger < sharing.hungryBelow
}

/**
 * Others in view. A human inside a solid shelter is not seen (D-080).
 * @param others All humans in the world, the viewer included.
 * @param selfId Id of the viewer, left out of the result.
 * @param visible Whether a map position is in view.
 * @param world World state, for config and shelters.
 * @returns What can be observed of each other human in view.
 */
function seeHumans(others: Human[], selfId: string, visible: IsVisible, world: WorldState): SeenHuman[] {
  const { sharing } = world.config.social
  const spots = hasExclusiveSpots(world.config)
  const humans: SeenHuman[] = []
  for (const other of others) {
    if (other.id === selfId || !visible(other.position) || isInside(world, other)) continue
    humans.push({
      id: other.id,
      pos: { ...other.position },
      activity: other.activity.kind,
      targetId: other.activity.targetId,
      ...(looksHungry(other, sharing) ? { hungry: true } : {}),
      ...(spots && holdsSpot(other) ? { busy: true } : {}),
    })
  }
  return humans
}

/**
 * The animals in view.
 * @param animals All animals in the world.
 * @param visible Whether a map position is in view.
 * @returns Id and a copied position of each animal in view.
 */
function seeAnimals(animals: Animal[], visible: IsVisible): NonNullable<Percepts['animals']> {
  return animals.filter((animal) => visible(animal.pos)).map(({ id, pos }) => ({ id, pos: { ...pos } }))
}

/**
 * Vision is a circle around the human. There is no line of sight in V1.
 * @param world World state to read.
 * @param human The viewer.
 * @param things Listing from `listVisible`; built from `world` when omitted.
 * @returns The tiles, food, shelters, humans and animals in view.
 */
export function perceive(world: WorldState, human: Human, things: Visible = listVisible(world)): Percepts {
  const radius = world.config.visionRadius
  const { map } = world
  const center = human.position
  /**
   * Whether a position lies within the viewer's vision circle.
   * @param pos Map position to test.
   * @returns True when it is within the vision radius.
   */
  const visible: IsVisible = (pos) => distanceSquared(map, center, pos) <= radius * radius

  return {
    tiles: seeTiles(map, center, radius, visible),
    food: seeFood(things.resources, visible),
    shelters: seeShelters(map, things.structures, center, visible),
    humans: seeHumans(things.humans, human.id, visible, world),
    ...(things.animals ? { animals: seeAnimals(things.animals, visible) } : {}),
  }
}
