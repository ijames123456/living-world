import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { POPULATION_CONFIG } from '../../src/simulation/engine/config'

/** The New Game config as it was in v2.2: without trait drift and with the cap of 30, as the pinned runs were taken. */
export function v22Config(options: Parameters<typeof normalizeOptions>[0]) {
  const sim = toSimConfig(normalizeOptions(options))
  delete sim.traitDrift
  sim.population = structuredClone(POPULATION_CONFIG)
  return sim
}
