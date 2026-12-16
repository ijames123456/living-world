import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, validateConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import { listAnimals, listHumans } from '../../src/simulation/selectors'

/** One thirsty, hungry, empty-handed human with a deer two tiles away, on a map with no water. */
function scene(searchWaterBelow = 50) {
  const sim = structuredClone(DEFAULT_CONFIG)
  sim.humanCount = 1
  sim.animals.enabled = true
  sim.animals.count = 1
  sim.ai.searchWaterBelow = searchWaterBelow
  const world = createWorld({ seed: 1, sim })
  const human = listHumans(world)[0]!
  const deer = listAnimals(world)[0]!
  world.map.tiles = world.map.tiles.map((tile) => (tile === 'water' ? 'grass' : tile))
  for (let dx = 0; dx <= 2; dx++) setTile(world, human.position.x + dx, human.position.y, 'grass')
  deer.pos = { x: human.position.x + 2, y: human.position.y }
  human.needs.thirst = 45
  human.needs.hunger = 30
  human.personality.courage = 1
  human.personality.curiosity = 0
  return { world, human }
}

type World = ReturnType<typeof createWorld>

function setTile(world: World, x: number, y: number, tile: World['map']['tiles'][number]) {
  world.map.tiles[y * world.map.width + x] = tile
}

const decided = ({ world, human }: ReturnType<typeof scene>) => {
  tick(world)
  return human.activity
}

describe('finding water first (D-073)', () => {
  it('searches instead of hunting when thirsty and no drinking spot is known', () => {
    expect(decided(scene())).toMatchObject({ kind: 'explore', seeking: true })
  })

  it('searches when the only water seen cannot be reached', () => {
    const s = scene()
    const x = s.human.position.x
    const y = s.human.position.y - 4
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) setTile(s.world, x + dx, y + dy, 'rock')
    setTile(s.world, x, y, 'water')
    expect(decided(s)).toMatchObject({ kind: 'explore', seeking: true })
  })

  it('hunts as before when a drinking spot can be reached', () => {
    const s = scene()
    setTile(s.world, s.human.position.x - 1, s.human.position.y, 'water')
    expect(decided(s).kind).toBe('hunt')
  })

  it('hunts as before when not yet thirsty', () => {
    const s = scene()
    s.human.needs.thirst = 60
    expect(decided(s).kind).toBe('hunt')
  })

  it('hunts as before when the rule is off', () => {
    expect(decided(scene(0)).kind).toBe('hunt')
  })

  it('does not stop to gather wood or build', () => {
    const s = scene()
    s.human.needs.energy = 50
    s.world.config.animals.enabled = false
    delete s.world.animals
    for (const id of Object.keys(s.world.structures)) delete s.world.structures[id]
    expect(decided(s).kind).toBe('explore')
  })

  it('is the same for the same seed', () => {
    const a = scene()
    const b = scene()
    for (let i = 0; i < 200; i++) {
      tick(a.world)
      tick(b.world)
    }
    expect(a.world).toEqual(b.world)
  })

  it('rejects a threshold the simulation cannot run', () => {
    const config = structuredClone(DEFAULT_CONFIG)
    config.ai.searchWaterBelow = -1
    expect(() => validateConfig(config)).toThrow(/ai.searchWaterBelow/)
  })
})
