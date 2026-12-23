import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { applyCommands, validateCommand } from '../../src/simulation/engine/commands'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Command, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { baseTraits } from '../../src/simulation/human/createHumans'
import { listHumans } from '../../src/simulation/selectors'
import { summarizeWorld } from '../../src/simulation/worldStatus'
import { baseRegion } from '../../src/simulation/world/base'
import { replay } from './commandScript'

function populationSim(seed: number): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount: 4 }))
  // Not about wolves (T-043 C4).
  delete sim.wolves
  return sim
}

function newGame(seed = 1): WorldState {
  return createWorld({ seed, sim: populationSim(seed) })
}

function freeTile(world: WorldState) {
  const { width } = world.map
  const index = baseRegion(world).findIndex((reached, i) => reached && world.map.tiles[i] === 'grass')
  return { x: index % width, y: Math.floor(index / width) }
}

function add(world: WorldState, extra: Partial<Extract<Command, { type: 'add_human' }>> = {}): Command {
  return { type: 'add_human', pos: freeTile(world), sex: 'female', archetype: 'hunter', ...extra }
}

describe('Creator add_human and remove_human (T-043 C3b)', () => {
  it('adds an adult with the archetype traits, a record and no random draw', () => {
    const world = newGame()
    const rngBefore = JSON.stringify([world.rng, world.population!.rng])
    const idBefore = world.nextId
    const events: SimEvent[] = []
    expect(applyCommands(world, [add(world)], events)).toBe(1)
    expect(JSON.stringify([world.rng, world.population!.rng])).toBe(rngBefore)
    const human = world.humans[`human-${idBefore}`]!
    expect(human.personality).toEqual(baseTraits('hunter'))
    expect(human.life).toMatchObject({ sex: 'female', generation: 1, motherId: null, fatherId: null })
    expect(world.tick - human.life!.bornTick).toBe(world.config.population!.adultAgeTicks)
    expect(world.population!.records[human.id]).toMatchObject({ name: 'E', diedTick: null })
    expect(events.map((e) => e.type)).toEqual(['creator.human_added'])
    expect(events[0]!.actors).toEqual([human.id])
  })

  it('refuses without a population, past the cap, on a bad tile and on bad choices', () => {
    const plain = createWorld({ seed: 1, sim: DEFAULT_CONFIG })
    expect(validateCommand(plain, add(plain))).toBe('population_off')
    expect(validateCommand(plain, { type: 'remove_human', humanId: 'human-1' })).toBe('population_off')

    const world = newGame()
    expect(validateCommand(world, add(world, { sex: 'x' as never }))).toBe('bad_choice')
    expect(validateCommand(world, add(world, { archetype: 'king' as never }))).toBe('bad_choice')
    expect(validateCommand(world, add(world, { pos: { x: -1, y: 0 } }))).toBe('out_of_map')
    expect(validateCommand(world, { type: 'remove_human', humanId: 'nobody' })).toBe('unknown_human')

    world.config.population!.maxPopulation = listHumans(world).length
    expect(validateCommand(world, add(world))).toBe('population_full')
  })

  it('lets a New Game world grow to 50 and no further (D-111)', () => {
    const sim = toSimConfig(normalizeOptions({ seed: 1, humanCount: 49 }))
    const world = createWorld({ seed: 1, sim })
    expect(validateCommand(world, add(world))).toBeNull()

    applyCommands(world, [add(world)], [])

    expect(listHumans(world)).toHaveLength(50)
    expect(validateCommand(world, add(world))).toBe('population_full')
  })

  it('gives letter names to people added to a save with number names (D-092)', () => {
    const world = newGame()
    listHumans(world).forEach((human, i) => {
      human.identity.name = String(i + 1)
      world.population!.records[human.id]!.name = String(i + 1)
    })
    applyCommands(world, [add(world)], [])
    applyCommands(world, [add(world)], [])
    const names = listHumans(world).map((human) => human.identity.name)
    expect(names.toSorted()).toEqual(['1', '2', '3', '4', 'E', 'F'])
  })

  it('removes a human as a death with cause removed', () => {
    const world = newGame()
    const target = listHumans(world)[0]!
    const events: SimEvent[] = []
    applyCommands(world, [{ type: 'remove_human', humanId: target.id }], events)
    expect(world.humans[target.id]).toBeUndefined()
    expect(world.population!.records[target.id]).toMatchObject({ cause: 'removed', diedTick: world.tick })
    expect(events.map((e) => e.type)).toEqual(['human.died', 'creator.human_removed'])
  })

  it('brings an extinct world back to life', () => {
    const world = newGame()
    const events: SimEvent[] = []
    for (const human of listHumans(world)) {
      applyCommands(world, [{ type: 'remove_human', humanId: human.id }], events)
    }
    expect(events.filter((e) => e.type === 'world.extinct')).toHaveLength(1)
    expect(summarizeWorld(world).extinct).toBe(true)
    applyCommands(world, [add(world)], [])
    expect(summarizeWorld(world).extinct).toBe(false)
    expect(() => {
      for (let n = 0; n < 50; n++) tick(world)
    }).not.toThrow()
    expect(listHumans(world)).toHaveLength(1)
  })

  it('never reuses an id after a removal', () => {
    const world = newGame()
    const ids = new Set(Object.keys(world.population!.records))
    for (let n = 0; n < 3; n++) {
      const [first] = listHumans(world)
      applyCommands(world, [{ type: 'remove_human', humanId: first!.id }, add(world)], [])
    }
    const all = Object.keys(world.population!.records)
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBe(ids.size + 3)
  })

  it.each([1, 2, 7])('replays seed %i with adds and removes to the same JSON', (seed) => {
    const sim = populationSim(seed)
    const live = createWorld({ seed, sim })
    const ticks = 600
    for (let n = 0; n < ticks; n++) {
      const commands: Command[] = []
      if (n % 100 === 10) commands.push(add(live, { sex: n % 200 === 10 ? 'male' : 'female', archetype: 'social' }))
      if (n % 100 === 60) commands.push({ type: 'remove_human', humanId: listHumans(live)[0]!.id })
      tick(live, commands)
    }
    expect(live.creator.records.length).toBeGreaterThan(5)
    const again = replay(seed, sim, structuredClone(live.creator), ticks)
    expect(JSON.stringify(again)).toBe(JSON.stringify(live))
  })
})
