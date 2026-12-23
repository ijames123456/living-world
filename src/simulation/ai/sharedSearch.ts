/** The map as the human knows it, and the search that the routes of one decision share. */
import type { GridSize, TilePos } from '../../shared/utils/grid'
import { tileIndex } from '../memory/tileIndex'
import type { DecisionInput } from './decide'
import { createSearchBuffers, searchGrass, type Search } from './search'

/**
 * The map's size as the human knows it: memory is indexed like the map, edges joined or not (D-075).
 * @param input - What the human knows and perceives this tick.
 * @returns The map's width, height and wrap setting.
 */
export const mapSize = ({ config }: DecisionInput): GridSize => ({
  width: config.mapSize,
  height: config.mapSize,
  wrap: config.wrap,
})

/**
 * While a decision runs, its routes over remembered grass share one complete search from
 * the human's tile instead of searching again for each goal. Memory and position do not
 * change during a decision, so the results are the same.
 */
let scope: { input: DecisionInput; search: Search | null; water?: TilePos[] | null } | null = null
// Its own arrays: other searches in the same decision must not overwrite it.
const scopeBuffers = createSearchBuffers()

/**
 * Runs `decide` with routes for `input` sharing one search. Not re-entrant: a nested scope
 * would overwrite the shared arrays of the outer one, so it throws.
 * @param input - The decision input whose routes share a search.
 * @param decide - The decision to run.
 * @returns What `decide` returns.
 * @throws Error if called while another scope is running.
 */
export function withSharedSearch<T>(input: DecisionInput, decide: () => T): T {
  if (scope) throw new Error('withSharedSearch is not re-entrant')
  scope = { input, search: null }
  try {
    return decide()
  } finally {
    scope = null
  }
}

/**
 * The shared complete search for `input`, or null outside its decision. It is made on first use.
 * @param input - What the human knows and perceives this tick.
 * @returns The search over remembered grass, or null.
 */
export function sharedSearch(input: DecisionInput): Search | null {
  if (scope?.input !== input) return null
  const size = mapSize(input)
  scope.search ??= searchGrass(size, input.self.position, tileIndex(size, input.memory.tiles).grass, scopeBuffers)
  return scope.search
}

/**
 * The drinking-spot route of the running decision for `input`, made once. Outside that decision
 * it is made on every call.
 * @param input - What the human knows and perceives this tick.
 * @param make - Finds the route.
 * @returns A fresh copy of the route, or null.
 */
export function sharedWaterRoute(input: DecisionInput, make: () => TilePos[] | null): TilePos[] | null {
  if (scope?.input !== input) return make()
  if (scope.water === undefined) scope.water = make()
  return scope.water && scope.water.map((pos) => ({ ...pos }))
}
