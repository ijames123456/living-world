/** Read-only access for rendering and UI (D-013). */
import { toIndex } from '../shared/utils/grid'
import type { Human, ResourceNode, Structure, Tile, TileMap, WorldState } from './engine/types'

export function getTile(map: TileMap, x: number, y: number): Tile {
  return map.tiles[toIndex(map, { x, y })]!
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

export function listResources(world: WorldState): ResourceNode[] {
  return Object.values(world.resources).sort(byId)
}

export function listStructures(world: WorldState): Structure[] {
  return Object.values(world.structures).sort(byId)
}

export function listHumans(world: WorldState): Human[] {
  return Object.values(world.humans).sort(byId)
}
