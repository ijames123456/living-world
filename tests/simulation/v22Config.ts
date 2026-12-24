import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { POPULATION_CONFIG } from '../../src/simulation/engine/config'

/** The New Game config as it was in v2.2: without trait drift or animal rest (D-113), and with the cap of 30, as the pinned runs were taken. */
export function v22Config(options: Parameters<typeof normalizeOptions>[0]) {
  const sim = toSimConfig(normalizeOptions(options))
  delete sim.traitDrift
  delete sim.animals.rest
  delete sim.wolves?.rest
  sim.population = structuredClone(POPULATION_CONFIG)
  return sim
}
