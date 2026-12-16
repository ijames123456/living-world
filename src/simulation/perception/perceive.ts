import { toIndex, type TilePos } from '../../shared/utils/grid'
import type { Activity, Animal, Human, ResourceNode, Structure, Tile, WorldState } from '../engine/types'
import { listAnimals, listHumans, listResources, listStructures } from '../selectors'

/** What one human sees this tick. */
export interface Percepts {
  tiles: { index: number; tile: Tile }[]
  food: { id: string; pos: TilePos; amount: number }[]
  /** Wood trees in view (T-030a). */
  trees: { id: string; pos: TilePos; amount: number }[]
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
}

/** The world's things in id order, listed once for every human that perceives this tick. */
export interface Visible {
  resources: ResourceNode[]
  structures: Structure[]
  humans: Human[]
  /** Absent in a world without animals. */
  animals?: Animal[]
}

export function listVisible(world: WorldState): Visible {
  return {
    resources: listResources(world),
    structures: listStructures(world),
    humans: listHumans(world),
    ...(world.animals ? { animals: listAnimals(world) } : {}),
  }
}

type IsVisible = (pos: TilePos) => boolean

function seeTiles(map: WorldState['map'], center: TilePos, radius: number, visible: IsVisible): Percepts['tiles'] {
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

/** Food and trees in view. Water is seen as a tile, not as a resource. */
function seeResources(resources: ResourceNode[], visible: IsVisible): Pick<Percepts, 'food' | 'trees'> {
  const food: Percepts['food'] = []
  const trees: Percepts['trees'] = []
  for (const resource of resources) {
    if (resource.kind === 'water' || !visible(resource.pos)) continue
    const seen = { id: resource.id, pos: { ...resource.pos }, amount: resource.amount }
    if (resource.kind === 'food') food.push(seen)
    else trees.push(seen)
  }
  return { food, trees }
}

/** A shelter is in view when its tile nearest to the human is. */
function seeShelters(structures: Structure[], center: TilePos, visible: IsVisible): Percepts['shelters'] {
  const shelters: Percepts['shelters'] = []
  for (const { id, pos, size } of structures) {
    const nearest = {
      x: Math.min(Math.max(center.x, pos.x), pos.x + size - 1),
      y: Math.min(Math.max(center.y, pos.y), pos.y + size - 1),
    }
    if (visible(nearest)) shelters.push({ id, pos: { ...pos }, size })
  }
  return shelters
}

function looksHungry(human: Human, sharing: WorldState['config']['social']['sharing']): boolean {
  return sharing.enabled && human.inventory.food === 0 && human.needs.hunger < sharing.hungryBelow
}

function seeHumans(
  others: Human[],
  selfId: string,
  visible: IsVisible,
  sharing: WorldState['config']['social']['sharing'],
): SeenHuman[] {
  const humans: SeenHuman[] = []
  for (const other of others) {
    if (other.id === selfId || !visible(other.position)) continue
    humans.push({
      id: other.id,
      pos: { ...other.position },
      activity: other.activity.kind,
      targetId: other.activity.targetId,
      ...(looksHungry(other, sharing) ? { hungry: true } : {}),
    })
  }
  return humans
}

function seeAnimals(animals: Animal[], visible: IsVisible): NonNullable<Percepts['animals']> {
  return animals.filter((animal) => visible(animal.pos)).map(({ id, pos }) => ({ id, pos: { ...pos } }))
}

/** Vision is a circle around the human. There is no line of sight in V1. */
export function perceive(world: WorldState, human: Human, things: Visible = listVisible(world)): Percepts {
  const radius = world.config.visionRadius
  const { x: cx, y: cy } = human.position
  const visible: IsVisible = ({ x, y }) => (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius

  return {
    tiles: seeTiles(world.map, human.position, radius, visible),
    ...seeResources(things.resources, visible),
    shelters: seeShelters(things.structures, human.position, visible),
    humans: seeHumans(things.humans, human.id, visible, world.config.social.sharing),
    ...(things.animals ? { animals: seeAnimals(things.animals, visible) } : {}),
  }
}
