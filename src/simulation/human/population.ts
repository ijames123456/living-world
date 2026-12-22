import { createRng, deriveSeed, nextInt, type RngState } from '../../shared/rng/rng'
import { letterName } from '../../shared/utils/letterName'
import type { PopulationConfig } from '../engine/config'
import type { Archetype, Human, Life, LifeRecord, Sex, WorldState } from '../engine/types'
import { createMemory } from '../memory/memory'
import { idle } from './activity'
import { baseTraits, humanColour, innateOf } from './createHumans'

/**
 * Half of each sex, in a random order; with an odd count the extra one is drawn.
 * @param rng Population stream, advanced in place: one draw for an odd count, then the shuffle draws.
 * @param count Number of founders.
 * @returns One sex per founder.
 */
function founderSexes(rng: RngState, count: number): Sex[] {
  const half = Math.floor(count / 2)
  const sexes: Sex[] = [...new Array<Sex>(half).fill('female'), ...new Array<Sex>(half).fill('male')]
  if (count % 2 === 1) sexes.push(nextInt(rng, 0, 1) === 0 ? 'female' : 'male')
  for (let i = sexes.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i)
    ;[sexes[i], sexes[j]] = [sexes[j]!, sexes[i]!]
  }
  return sexes
}

/**
 * A founder is an adult of generation 1 with no parents (D-081, Q5).
 * @param rng Population stream, advanced in place: age first, then lifespan.
 * @param config The population settings.
 * @param sex The sex of the founder.
 * @returns The life, with `bornTick` counted back from tick 0.
 */
function founderLife(rng: RngState, config: PopulationConfig, sex: Sex): Life {
  const age = config.adultAgeTicks + nextInt(rng, 0, config.founderExtraAgeTicks)
  const spread = config.lifespanSpreadTicks
  return {
    sex,
    bornTick: -age,
    lifespan: config.lifespanTicks + nextInt(rng, -spread, spread),
    hp: config.hp.max,
    generation: 1,
    motherId: null,
    fatherId: null,
    lastBirthTick: null,
  }
}

/**
 * Turns a new world into a population world: a sex, an age and a record for every founder. All
 * draws come from the population stream, so `world.rng` and the other streams do not move.
 * @param world The new world; its `population` is set.
 * @param config The population settings.
 * @param founders The founders; each gets a `life`, changed in place.
 */
export function addFounders(world: WorldState, config: PopulationConfig, founders: readonly Human[]): void {
  const rng = createRng(deriveSeed(world.seed, 'population'))
  const sexes = founderSexes(rng, founders.length)
  world.population = { nextNumber: founders.length + 1, records: {}, rng }
  for (const [i, human] of founders.entries()) {
    const life = founderLife(rng, config, sexes[i]!)
    human.life = life
    world.population.records[human.id] = {
      id: human.id,
      name: human.identity.name,
      sex: life.sex,
      colour: human.identity.appearance.colour,
      archetype: human.identity.archetype,
      generation: life.generation,
      motherId: life.motherId,
      fatherId: life.fatherId,
      bornTick: life.bornTick,
      diedTick: null,
      cause: null,
    }
  }
}

/**
 * The record of a living human, taken from its identity and life: no death yet.
 * @param human A human with a `life`.
 * @returns A new record for `world.population.records`.
 */
export function lifeRecordOf(human: Human): LifeRecord {
  const life = human.life!
  return {
    id: human.id,
    name: human.identity.name,
    sex: life.sex,
    colour: human.identity.appearance.colour,
    archetype: human.identity.archetype,
    generation: life.generation,
    motherId: life.motherId,
    fatherId: life.fatherId,
    bornTick: life.bornTick,
    diedTick: null,
    cause: null,
  }
}

/**
 * The life of a Creator-added adult: just of adult age now, the base lifespan, full HP,
 * generation 1 and no parents.
 * @param world The world, for the current tick.
 * @param config The population settings.
 * @param sex The chosen sex.
 * @returns The new life.
 */
function adultLife(world: WorldState, config: PopulationConfig, sex: Sex): Life {
  return {
    sex,
    bornTick: world.tick - config.adultAgeTicks,
    lifespan: config.lifespanTicks,
    hp: config.hp.max,
    generation: 1,
    motherId: null,
    fatherId: null,
    lastBirthTick: null,
  }
}

/**
 * A new adult for the Creator's `add_human` (D-081, Q12): the archetype's base traits, full needs
 * and HP, generation 1, no parents. It draws nothing. The caller has checked that the world has a
 * population.
 * @param world The world to add the human to; its id counter and population number move on.
 * @param config The population settings.
 * @param choice Where the human stands, its sex and its archetype.
 * @returns The new human, already in the world and the records.
 */
export function addAdult(
  world: WorldState,
  config: PopulationConfig,
  choice: { pos: { x: number; y: number }; sex: Sex; archetype: Archetype },
): Human {
  const population = world.population!
  const number = population.nextNumber++
  const memory = createMemory(world.map.tiles.length)
  memory.origin = { ...choice.pos }
  const personality = baseTraits(choice.archetype)
  const human: Human = {
    id: `human-${world.nextId++}`,
    identity: { name: letterName(number), archetype: choice.archetype, appearance: { colour: humanColour(number - 1) } },
    personality,
    ...innateOf(world.config, personality),
    needs: { hunger: 100, thirst: 100, energy: 100, social: 100 },
    position: { ...choice.pos },
    inventory: { food: 0, wood: 0 },
    memory,
    activity: idle(world.tick),
    status: { critical: [], speedMultiplier: 1 },
    life: adultLife(world, config, choice.sex),
  }
  world.humans[human.id] = human
  population.records[human.id] = lifeRecordOf(human)
  return human
}
