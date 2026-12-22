import { nextFloat, nextInt, type RngState } from '../../shared/rng/rng'
import { manhattan, neighbors4, toIndex, type TilePos } from '../../shared/utils/grid'
import { letterName } from '../../shared/utils/letterName'
import type { PopulationConfig } from '../engine/config'
import type { Human, Life, SimEvent, Traits, WorldState } from '../engine/types'
import { createMemory, knowHuman, remember } from '../memory/memory'
import { listHumans } from '../selectors'
import { footprintOf, shelterEnteredFrom } from '../world/shelters'
import { humanColour, innateOf, nearestArchetype, TRAIT_KEYS } from './createHumans'
import { idle } from './activity'
import { lifeRecordOf } from './population'

const round2 = (value: number) => Math.round(value * 100) / 100

/** A human resting in a shelter, solid or not (A6): `rest` with a target. */
function restsInShelter({ activity }: Human): boolean {
  return activity.kind === 'rest' && activity.targetId !== null
}

function parentsOf(human: Human): string[] {
  const { motherId, fatherId } = human.life!
  return [motherId, fatherId].filter((id): id is string => id !== null)
}

/** Parents, and their parents read from the records, which outlive the dead. */
function ancestorsOf(world: WorldState, human: Human): Set<string> {
  const parents = parentsOf(human)
  const ancestors = new Set(parents)
  // Loop over the array, not the set: the set grows in the loop and the new ids must not be visited.
  for (const id of parents) {
    const record = world.population!.records[id]
    for (const grandparent of [record?.motherId, record?.fatherId]) {
      if (grandparent) ancestors.add(grandparent)
    }
  }
  return ancestors
}

/** B7: parent and child, grandparent and grandchild, and siblings or half-siblings. */
function areKin(world: WorldState, a: Human, b: Human): boolean {
  const ofA = ancestorsOf(world, a)
  const ofB = ancestorsOf(world, b)
  if (ofA.has(b.id) || ofB.has(a.id)) return true
  const parentsOfB = new Set(parentsOf(b))
  return parentsOf(a).some((id) => parentsOfB.has(id))
}

function isReady(world: WorldState, config: PopulationConfig, human: Human): boolean {
  const { life, status } = human
  if (world.tick - life!.bornTick < config.adultAgeTicks) return false
  if (life!.lastBirthTick !== null && world.tick - life!.lastBirthTick < config.birthCooldownTicks) return false
  if (restsInShelter(human)) return false
  return !status.critical.includes('hunger') && !status.critical.includes('thirst')
}

function likes(config: PopulationConfig, from: Human, to: Human): boolean {
  return (from.memory.humans[to.id]?.affinity ?? 0) >= config.birthAffinity
}

/** B1 to B5 and B7 for one woman and one man. B6 is checked by the caller. */
function canHaveChild(world: WorldState, config: PopulationConfig, mother: Human, father: Human): boolean {
  if (manhattan(world.map, mother.position, father.position) > config.birthDistance) return false
  if (!likes(config, mother, father) || !likes(config, father, mother)) return false
  if (!isReady(world, config, mother) || !isReady(world, config, father)) return false
  return !areKin(world, mother, father)
}

/** The first grass neighbour of the mother that is not part of a shelter or its entry tile; else her own tile. */
function birthTile(world: WorldState, mother: Human): TilePos {
  const structures = Object.values(world.structures)
  const taken = new Set(structures.flatMap((structure) => footprintOf(world.map, structure)))
  for (const pos of neighbors4(world.map, mother.position)) {
    const index = toIndex(world.map, pos)
    if (world.map.tiles[index] !== 'grass' || taken.has(index)) continue
    if (shelterEnteredFrom(world, pos) === null) return pos
  }
  return { ...mother.position }
}

/**
 * The traits of a child: the mean of the parents' birth traits plus noise. A parent without
 * `innate` (drift off) gives its `personality`. Draws one number per trait.
 *
 * @param rng - The population stream.
 * @param config - The population settings.
 * @param mother - The mother.
 * @param father - The father.
 * @returns The child's traits.
 */
function childTraits(rng: RngState, config: PopulationConfig, mother: Human, father: Human): Traits {
  const ofMother = mother.innate ?? mother.personality
  const ofFather = father.innate ?? father.personality
  const traits = { ...ofMother }
  for (const key of TRAIT_KEYS) {
    const mean = (ofMother[key] + ofFather[key]) / 2
    const noise = (nextFloat(rng) * 2 - 1) * config.traitNoise
    traits[key] = Math.min(1, Math.max(0, round2(mean + noise)))
  }
  return traits
}

function bond(self: Human, other: Human, affinity: number, tick: number): void {
  const known = knowHuman(self.memory, other.id, tick, other.position)
  known.affinity = affinity
}

/**
 * The life of a newborn: born now, full HP, one generation past the later of its parents.
 * @param world The world, for the current tick.
 * @param config The population settings.
 * @param drawn The sex and lifespan already drawn for the child.
 * @param mother The mother.
 * @param father The father.
 * @returns The new life.
 */
function childLife(
  world: WorldState,
  config: PopulationConfig,
  drawn: Pick<Life, 'sex' | 'lifespan'>,
  mother: Human,
  father: Human,
): Life {
  return {
    sex: drawn.sex,
    bornTick: world.tick,
    lifespan: drawn.lifespan,
    hp: config.hp.max,
    generation: Math.max(mother.life!.generation, father.life!.generation) + 1,
    motherId: mother.id,
    fatherId: father.id,
    lastBirthTick: null,
  }
}

/**
 * Makes the child and enters it in the world and the records. Draws: sex, lifespan, traits.
 * @param world The world; its id counter and population number move on.
 * @param config The population settings.
 * @param mother The mother.
 * @param father The father.
 * @returns The newborn.
 */
function bear(world: WorldState, config: PopulationConfig, mother: Human, father: Human): Human {
  const population = world.population!
  const { rng } = population
  const sex = nextInt(rng, 0, 1) === 0 ? 'female' : 'male'
  const lifespan = config.lifespanTicks + nextInt(rng, -config.lifespanSpreadTicks, config.lifespanSpreadTicks)
  const personality = childTraits(rng, config, mother, father)
  const number = population.nextNumber++
  const position = birthTile(world, mother)
  const memory = createMemory(world.map.tiles.length)
  memory.origin = { ...position }
  const child: Human = {
    id: `human-${world.nextId++}`,
    identity: { name: letterName(number), archetype: nearestArchetype(personality), appearance: { colour: humanColour(number - 1) } },
    personality,
    ...innateOf(world.config, personality),
    needs: { hunger: 100, thirst: 100, energy: 100, social: 100 },
    position,
    inventory: { food: 0, wood: 0 },
    memory,
    activity: idle(world.tick),
    status: { critical: [], speedMultiplier: 1 },
    life: childLife(world, config, { sex, lifespan }, mother, father),
  }
  world.humans[child.id] = child
  population.records[child.id] = lifeRecordOf(child)
  return child
}

function welcome(world: WorldState, config: PopulationConfig, child: Human, parents: Human[]): void {
  for (const parent of parents) {
    parent.life!.lastBirthTick = world.tick
    bond(parent, child, config.parentChildAffinity, world.tick)
    bond(child, parent, config.parentChildAffinity, world.tick)
    remember(parent.memory, { tick: world.tick, type: 'child_born', withId: child.id }, world.config.experienceCapacity)
  }
}

/**
 * Births of this tick (D-081, section 3.3), run after the actions so a newborn first perceives
 * and decides next tick. Pairs are tried woman by woman in id order, each human at most once.
 */
export function birthSystem(world: WorldState, events: SimEvent[]): void {
  const config = world.config.population
  if (!config || !world.population) return
  const humans = listHumans(world)
  const men = humans.filter((human) => human.life?.sex === 'male')
  const taken = new Set<string>()
  let alive = humans.length
  for (const mother of humans) {
    if (alive >= config.maxPopulation) return
    if (mother.life?.sex !== 'female') continue
    const father = men.find((man) => !taken.has(man.id) && canHaveChild(world, config, mother, man))
    if (!father) continue
    const child = bear(world, config, mother, father)
    welcome(world, config, child, [mother, father])
    taken.add(father.id)
    alive++
    events.push({ tick: world.tick, type: 'human.born', actors: [child.id, mother.id, father.id], data: {} })
  }
}
