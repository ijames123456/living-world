import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'

/** The New Game config: no starting shelter, 6 humans, animals and food sharing on, edges joined. */
function newGameWorld(seed: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  return createWorld({ seed, sim })
}

/** Tile indices that were a tree at the start and are grass now. */
function felled(start: readonly string[], world: WorldState): number[] {
  const out: number[] = []
  start.forEach((tile, index) => {
    if (tile === 'tree' && world.map.tiles[index] !== 'tree') out.push(index)
  })
  return out
}

// New Game worlds join their edges (D-075): humans range further, so these long runs take longer.
describe('chopping in a New Game world (D-073)', { timeout: 180_000 }, () => {
  it('gives the same world, felled trees included, for the same seed', () => {
    const run = () => {
      const world = newGameWorld(5)
      const start = world.map.tiles.slice()
      for (let i = 0; i < 4000; i++) tick(world)
      return { world, felled: felled(start, world) }
    }
    const a = run()
    const b = run()
    expect(a.felled.length).toBeGreaterThan(0)
    expect(b.felled).toEqual(a.felled)
    expect(JSON.stringify(b.world)).toBe(JSON.stringify(a.world))
  })

  it('changes only felled trees and built-over tiles, keeps every wood unit accounted for and fells few trees in a long run', () => {
    const world = newGameWorld(9)
    const start = world.map.tiles.slice()
    const { config } = world
    for (let i = 0; i < 8000; i++) tick(world)

    start.forEach((tile, index) => {
      const now = world.map.tiles[index]
      // A solid shelter (D-080) stands on grass, felled or not.
      if (tile !== 'tree' && !(tile === 'grass' && now === 'structure')) expect(now).toBe(tile)
    })
    const down = felled(start, world)
    for (const index of down) expect(['grass', 'structure']).toContain(world.map.tiles[index])

    // Wood chopped = wood carried + wood spent on shelters.
    const partial = Object.values(world.treeWood ?? {}).reduce((sum, left) => sum + config.woodPerTree - left, 0)
    const chopped = down.length * config.woodPerTree + partial
    const carried = listHumans(world).reduce((sum, human) => sum + human.inventory.wood, 0)
    const built = Object.keys(world.structures).length
    expect(chopped).toBe(carried + built * config.actions.buildWoodCost)

    // Building stops at maxShelters, so at most that many shelters' wood plus full packs is cut.
    const most = config.maxShelters * config.actions.buildWoodCost + config.humanCount * config.actions.woodInventoryCapacity
    expect(down.length).toBeLessThanOrEqual(Math.ceil(most / config.woodPerTree))
  })
})
