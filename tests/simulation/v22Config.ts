import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'

/** The New Game config as it was in v2.2: without trait drift, which the pinned runs were taken without. */
export function v22Config(options: Parameters<typeof normalizeOptions>[0]) {
  const sim = toSimConfig(normalizeOptions(options))
  delete sim.traitDrift
  return sim
}
