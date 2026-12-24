import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { POPULATION_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { birthSystem } from '../../src/simulation/human/birth'
import { nearestArchetype } from '../../src/simulation/human/createHumans'
import { listHumans } from '../../src/simulation/selectors'

/** Tests use short times: that proves the mechanics, not the balance (D-081, section 9). */
const FAST = {
  ...POPULATION_CONFIG,
  adultAgeTicks: 100,
  lifespanTicks: 400,
  lifespanSpreadTicks: 50,
  founderExtraAgeTicks: 100,
  birthCooldownTicks: 50,
}

function newGame(seed: number, population = FAST, humanCount = 6): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount }))
  sim.population = { ...population }
  // Not about wolves (T-043 C4).
  delete sim.wolves
  delete sim.animals.rest
  return createWorld({ seed, sim })
}

interface Couple {
  world: WorldState
  mother: Human
  father: Human
}

/** A world where one woman and one man are ready: adult, close, fond of each other, no one else is. */
function couple(seed = 1): Couple {
  const world = newGame(seed)
  world.tick = 500
  const humans = listHumans(world)
  const mother = humans.find((h) => h.life!.sex === 'female')!
  const father = humans.find((h) => h.life!.sex === 'male')!
  mother.position = { x: 20, y: 20 }
  father.position = { x: 21, y: 20 }
  for (const [a, b] of [[mother, father], [father, mother]] as const) {
    a.memory.humans[b.id] = { lastSeenTick: 500, lastSeenPos: { ...b.position }, affinity: 15, familiarity: 0, lastInteractionTick: null }
  }
  // Everyone else stays far away and unfond, so only this pair can have a child.
  for (const other of humans) if (other !== mother && other !== father) other.position = { x: 100, y: 100 }
  return { world, mother, father }
}

function born(world: WorldState): SimEvent[] {
  const events: SimEvent[] = []
  birthSystem(world, events)
  return events
}

describe('birth (T-043 C2)', () => {
  it('gives a ready pair a child at once', () => {
    const { world, mother, father } = couple()
    const events = born(world)
    expect(events).toHaveLength(1)
    const child = world.humans[events[0]!.actors[0]!]!
    expect(events[0]).toMatchObject({ type: 'human.born', actors: [child.id, mother.id, father.id] })
    expect(child.id).toBe(`human-${world.nextId - 1}`)
    expect(child.identity.name).toBe('G')
    expect(world.population!.nextNumber).toBe(8)
    expect(child.life).toMatchObject({
      bornTick: 500,
      generation: 2,
      motherId: mother.id,
      fatherId: father.id,
      hp: 100,
      lastBirthTick: null,
    })
    expect(Math.abs(child.life!.lifespan - FAST.lifespanTicks)).toBeLessThanOrEqual(FAST.lifespanSpreadTicks)
    expect(child.needs).toEqual({ hunger: 100, thirst: 100, energy: 100, social: 100 })
    expect(child.inventory).toEqual({ food: 0, wood: 0 })
    expect(child.memory.origin).toEqual(child.position)
    expect(child.memory.places).toEqual({})
    expect(child.memory.heard).toEqual({})
    expect(world.population!.records[child.id]).toMatchObject({ name: 'G', generation: 2, motherId: mother.id, diedTick: null })
    expect(mother.life!.lastBirthTick).toBe(500)
    expect(father.life!.lastBirthTick).toBe(500)
  })

  it('puts the child beside the mother, on grass, and bonds it to both parents', () => {
    const { world, mother, father } = couple()
    const child = world.humans[born(world)[0]!.actors[0]!]!
    expect(Math.abs(child.position.x - mother.position.x) + Math.abs(child.position.y - mother.position.y)).toBeLessThanOrEqual(1)
    const { parentChildAffinity } = FAST
    expect(mother.memory.humans[child.id]!.affinity).toBe(parentChildAffinity)
    expect(father.memory.humans[child.id]!.affinity).toBe(parentChildAffinity)
    expect(child.memory.humans[mother.id]!.affinity).toBe(parentChildAffinity)
    expect(child.memory.humans[father.id]!.affinity).toBe(parentChildAffinity)
    expect(mother.memory.experiences.at(-1)).toMatchObject({ type: 'child_born', withId: child.id })
    expect(father.memory.experiences.at(-1)).toMatchObject({ type: 'child_born', withId: child.id })
    expect(child.memory.experiences).toEqual([])
  })

  it('inherits traits from the parents within the noise, to two decimals', () => {
    const { world, mother, father } = couple(3)
    const child = world.humans[born(world)[0]!.actors[0]!]!
    for (const key of Object.keys(child.personality) as (keyof Human['personality'])[]) {
      const mean = (mother.personality[key] + father.personality[key]) / 2
      expect(Math.abs(child.personality[key] - mean)).toBeLessThanOrEqual(FAST.traitNoise + 0.0051)
      expect(child.personality[key]).toBeGreaterThanOrEqual(0)
      expect(child.personality[key]).toBeLessThanOrEqual(1)
      expect(child.personality[key]).toBe(Math.round(child.personality[key] * 100) / 100)
    }
  })

  const blocked: [string, (c: Couple) => void][] = [
    ['B1 a child father', ({ world, father }) => (father.life!.bornTick = world.tick - 10)],
    ['B1 a child mother', ({ world, mother }) => (mother.life!.bornTick = world.tick - 10)],
    ['B2 mother is not fond enough', ({ mother, father }) => (mother.memory.humans[father.id]!.affinity = 14)],
    ['B2 father is not fond enough', ({ mother, father }) => (father.memory.humans[mother.id]!.affinity = 14)],
    ['B3 too far apart', ({ father }) => (father.position = { x: 23, y: 20 })],
    ['B3 resting in a shelter', ({ father }) => Object.assign(father.activity, { kind: 'rest', targetId: 'shelter-1' })],
    ['B4 critical hunger', ({ mother }) => (mother.status.critical = ['hunger'])],
    ['B4 critical thirst', ({ father }) => (father.status.critical = ['thirst'])],
    ['B5 mother had a child lately', ({ world, mother }) => (mother.life!.lastBirthTick = world.tick - 10)],
    ['B5 father had a child lately', ({ world, father }) => (father.life!.lastBirthTick = world.tick - 10)],
    ['B6 the population is full', ({ world }) => (world.config.population!.maxPopulation = 6)],
  ]
  it.each(blocked)('%s blocks a birth on its own', (_, spoil) => {
    const c = couple()
    spoil(c)
    expect(born(c.world)).toEqual([])
    expect(Object.keys(c.world.humans)).toHaveLength(6)
  })

  it('allows a birth again once the cooldown has passed', () => {
    const { world, mother, father } = couple()
    mother.life!.lastBirthTick = world.tick - FAST.birthCooldownTicks
    father.life!.lastBirthTick = world.tick - FAST.birthCooldownTicks
    expect(born(world)).toHaveLength(1)
  })

  const kin: [string, (c: Couple) => void][] = [
    ['parent and child', ({ mother, father }) => (father.life!.motherId = mother.id)],
    ['child and parent', ({ mother, father }) => (mother.life!.fatherId = father.id)],
    ['siblings', ({ mother, father }) => Object.assign(mother.life!, { motherId: 'x', fatherId: 'y' }) && Object.assign(father.life!, { motherId: 'x', fatherId: 'z' })],
    ['grandparent and grandchild', ({ world, mother, father }) => {
      world.population!.records['mid'] = { ...world.population!.records[father.id]!, id: 'mid', motherId: null, fatherId: father.id }
      mother.life!.motherId = 'mid'
    }],
  ]
  it.each(kin)('B7 does not pair %s', (_, relate) => {
    const c = couple()
    relate(c)
    expect(born(c.world)).toEqual([])
  })

  it('lets each human take part in one birth per tick', () => {
    const { world, mother, father } = couple()
    const other = listHumans(world).find((h) => h.life!.sex === 'female' && h !== mother)!
    other.position = { x: 20, y: 21 }
    other.memory.humans[father.id] = { lastSeenTick: 500, lastSeenPos: { ...father.position }, affinity: 15, familiarity: 0, lastInteractionTick: null }
    father.memory.humans[other.id] = { lastSeenTick: 500, lastSeenPos: { ...other.position }, affinity: 15, familiarity: 0, lastInteractionTick: null }
    expect(born(world)).toHaveLength(1)
  })

  it('picks the archetype nearest to the traits, without a draw', () => {
    expect(nearestArchetype({ curiosity: 0.8, sociability: 0.15, diligence: 0.5, caution: 0.4, courage: 0.65, generosity: 0.3, patience: 0.6 })).toBe('loner')
    expect(nearestArchetype({ curiosity: 0.5, sociability: 0.85, diligence: 0.4, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 })).toBe('social')
  })

  it('does nothing when the population feature is off', () => {
    const world = createWorld({ seed: 2 })
    for (let i = 0; i < 300; i++) expect(tick(world).events.some((e) => e.type === 'human.born')).toBe(false)
    expect(world.population).toBeUndefined()
  })
})

describe('births in a running world', () => {
  function run(seed: number, ticks: number): { world: WorldState; born: SimEvent[] } {
    const world = newGame(seed, { ...FAST, lifespanTicks: 100_000, birthAffinity: 3 })
    const events: SimEvent[] = []
    for (let i = 0; i < ticks; i++) events.push(...tick(world).events.filter((e) => e.type === 'human.born'))
    return { world, born: events }
  }

  it('is the same for the same seed', { timeout: 60_000 }, () => {
    const a = run(4, 2500)
    const b = run(4, 2500)
    expect(a.born.length).toBeGreaterThan(0)
    expect(JSON.stringify(a.world)).toBe(JSON.stringify(b.world))
  })

  it('keeps the records, the humans and the cap consistent', { timeout: 60_000 }, () => {
    const { world, born: events } = run(5, 2500)
    const humans = listHumans(world)
    expect(humans).toHaveLength(6 + events.length)
    expect(humans.length).toBeLessThanOrEqual(FAST.maxPopulation)
    expect(Object.keys(world.population!.records)).toHaveLength(humans.length)
    expect(new Set(humans.map((h) => h.identity.name)).size).toBe(humans.length)
    expect(new Set(humans.map((h) => h.identity.appearance.colour)).size).toBe(humans.length)
  })
})
