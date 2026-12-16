import { createRng, deriveSeed, nextInt, type RngState } from '../../shared/rng/rng'
import type { PopulationConfig } from '../engine/config'
import type { Human, Life, Sex, WorldState } from '../engine/types'

/** Half of each sex, in a random order; with an odd count the extra one is drawn. */
function founderSexes(rng: RngState, count: number): Sex[] {
  const half = Math.floor(count / 2)
  const sexes: Sex[] = [...Array<Sex>(half).fill('female'), ...Array<Sex>(half).fill('male')]
  if (count % 2 === 1) sexes.push(nextInt(rng, 0, 1) === 0 ? 'female' : 'male')
  for (let i = sexes.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i)
    ;[sexes[i], sexes[j]] = [sexes[j]!, sexes[i]!]
  }
  return sexes
}

/** A founder is an adult of generation 1 with no parents (D-081, Q5). */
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
