import { toIndex, type TilePos } from '../../shared/utils/grid'
import type { Activity, Human, ResourceNode, Structure, Tile, WorldState } from '../engine/types'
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
  /** Looks hungry; only set while food sharing is on (D-065). */
  hungry?: boolean
}

/** The world's things in id order, listed once for every human that perceives this tick. */
export interface Visible {
  resources: ResourceNode[]
  structures: Structure[]
  humans: Human[]
}

export function listVisible(world: WorldState): Visible {
  return {
    resources: listResources(world),
    structures: listStructures(world),
    humans: listHumans(world),
  }
}

/** Vision is a circle around the human. There is no line of sight in V1. */
export function perceive(world: WorldState, human: Human, things: Visible = listVisible(world)): Percepts {
  const radius = world.config.visionRadius
  const { x: cx, y: cy } = human.position
  const visible = ({ x, y }: TilePos) => (x - cx) ** 2 + (y - cy) ** 2 <= radius * radius

  const percepts: Percepts = { tiles: [], food: [], trees: [], shelters: [], humans: [] }
  const { map } = world
  for (let y = Math.max(0, cy - radius); y <= Math.min(map.height - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(map.width - 1, cx + radius); x++) {
      if (!visible({ x, y })) continue
      const index = toIndex(map, { x, y })
      percepts.tiles.push({ index, tile: map.tiles[index]! })
    }
  }
  for (const resource of things.resources) {
    if (resource.kind === 'water' || !visible(resource.pos)) continue
    const seen = { id: resource.id, pos: { ...resource.pos }, amount: resource.amount }
    if (resource.kind === 'food') percepts.food.push(seen)
    else percepts.trees.push(seen)
  }
  for (const { id, pos, size } of things.structures) {
    const nearest = {
      x: Math.min(Math.max(cx, pos.x), pos.x + size - 1),
      y: Math.min(Math.max(cy, pos.y), pos.y + size - 1),
    }
    if (visible(nearest)) percepts.shelters.push({ id, pos: { ...pos }, size })
  }
  const { sharing } = world.config.social
  for (const other of things.humans) {
    if (other.id === human.id || !visible(other.position)) continue
    percepts.humans.push({
      id: other.id,
      pos: { ...other.position },
      activity: other.activity.kind,
      targetId: other.activity.targetId,
      ...(sharing.enabled && other.needs.hunger < sharing.hungryBelow ? { hungry: true } : {}),
    })
  }
  if (world.animals) {
    percepts.animals = listAnimals(world)
      .filter((animal) => visible(animal.pos))
      .map(({ id, pos }) => ({ id, pos: { ...pos } }))
  }
  return percepts
}
