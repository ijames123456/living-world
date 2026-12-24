import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { v22Config } from './v22Config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

/**
 * Keys added by V2 knowledge transfer are left out, so the hash proves that adding them
 * changed nothing else while the feature is off (V2 design, section 13). The hashes were
 * retaken when D-054 (variable conversation length) changed conversations; before D-054
 * they were cf1abb5f and c4d8f059.
 * T-029 (D-055) changed spawn names and
 * positions, so they were retaken again (before: eca00626 and 5001fe78).
 * D-092 (letter names) retook the hashes: with number names put back, the old ones still pass.
 */
const V2_KEYS = new Set(['heard', 'knowledge'])

/*
 * T-030b (D-062) retook all five hashes. Behaviour did not change for these seeds: positions,
 * needs, activity kinds, inventories, events and the RNG state matched tick by tick over 4000
 * ticks before and after (seeds 1, 2 and 7, default config). The saved state did change: the
 * config has the build keys, and a resting human's activity now counts `workTicks` and names
 * the shelter it got into in `targetId`. Before T-030b: 3965484 and 8ee164e3 (V1 run),
 * fcee35a1, 47fd0a9e and 1f45c3b1 (default run).
 */

/**
 * Wood (T-030a, D-061) is left out the same way: its config keys, `inventory.wood`, the tree
 * resources and remembered trees. The hashes were NOT retaken for T-030a, so they prove that
 * adding wood changed nothing else in a run while no utility score uses it.
 */
/**
 * Shelter owners (SHELTER_ACCESS.md PR 1): `builderId` and `level` are data on every shelter and
 * nothing reads them while `config.shelterAccess` is off, so they are left out of the hashes and
 * the constants were NOT retaken. They prove the run itself did not change.
 */
const SHELTER_KEYS = new Set(['builderId', 'level'])

const WOOD_KEYS = new Set([
  // D-073 replaced the wood trees with choppable tree tiles: `woodPerTree` and `treeWood`
  // (absent unless a tree is chopped) are new. The hashes were NOT retaken for D-073.
  'woodPerTree',
  'treeWood',
  'treeCount',
  'treeNearCount',
  'treeNearDistance',
  'woodCapacity',
  'woodRegrowTicks',
  'gatherWoodTicksPerUnit',
  'woodInventoryCapacity',
  'wood',
  // Build failure memory (T-030b review): only written after a failed build.
  'buildRetryTicks',
  'buildFailedTick',
  'blockedSites',
])

/**
 * Traits added by D-064 are neutral for these humans, and food sharing (D-069) is off by
 * default, so their keys are left out and the hashes were not retaken. Animals (T-031c) are off
 * by default too: only their config key is left out. So is the joined map (D-075): `wrap` is
 * false in the config and on the map, and the hashes were NOT retaken for it.
 */
const TRAIT_KEYS = new Set(['courage', 'generosity', 'patience', 'sharing', 'animals', 'wrap'])

function isTree(value: unknown): boolean {
  return typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'tree'
}

function runHash(seed: number, ticks: number): string {
  const world = createWorld({ seed })
  // The feature is on by default since T5; off, V1 behaviour must come back exactly.
  world.config.social.knowledge.enabled = false
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(
    JSON.stringify(world, (key, value: unknown) =>
      key === 'creator' || SHELTER_KEYS.has(key) || V2_KEYS.has(key) || WOOD_KEYS.has(key) || TRAIT_KEYS.has(key) || isTree(value) ? undefined : value,
    ),
  )
}

/** Default config (knowledge on); only wood is left out. */
function defaultRunHash(seed: number, ticks: number): string {
  const world = createWorld({ seed })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(
    JSON.stringify(world, (key, value: unknown) => (key === 'creator' || SHELTER_KEYS.has(key) || WOOD_KEYS.has(key) || TRAIT_KEYS.has(key) || isTree(value) ? undefined : value)),
  )
}

/**
 * A New Game world, whose edges join (D-075). Only the Creator log (D-078) is left out, so the
 * hash also proves that commands change nothing in a run that has none.
 * `solid` false drops the D-080 and D-082 flags, which is how a New Game save made before them runs.
 */
function joinedRunHash(seed: number, ticks: number, solid: boolean): string {
  const sim = v22Config({ seed })
  // C1 (D-081) only adds data: without it the run must be what it was. Wolves (T-043 C4) need
  // population and go with it; the C4a flag is off in New Game, deleted only to state the intent.
  delete sim.wolves
  delete sim.shelterAccess
  delete sim.ai.buildWithoutReachableShelter
  delete sim.population
  if (!solid) {
    delete sim.solidShelters
    delete sim.exclusiveSpots
    delete sim.solidBushes
  }
  const world = createWorld({ seed, sim })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world, (key, value: unknown) => (key === 'creator' || SHELTER_KEYS.has(key) ? undefined : value)))
}

/** The full v2.2 New Game world (population and wolves on, T-043 C4); the Creator log left out. */
function v22RunHash(seed: number, ticks: number): string {
  const world = createWorld({ seed, sim: v22Config({ seed }) })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world, (key, value: unknown) => (key === 'creator' || SHELTER_KEYS.has(key) ? undefined : value)))
}

/** The New Game world as it is now: the v2.2 rules, trait drift (D-091), animal rest and communities. */
function v23RunHash(seed: number, ticks: number, communities = true): string {
  const sim = toSimConfig(normalizeOptions({ seed }))
  if (!communities) delete sim.communities
  const world = createWorld({ seed, sim })
  for (let i = 0; i < ticks; i++) tick(world)
  return hash(JSON.stringify(world, (key, value: unknown) => (key === 'creator' || SHELTER_KEYS.has(key) ? undefined : value)))
}

describe('golden run', () => {
  // The same world with communities off (D-115): the hashes of D-113.
  it.each([
    [1, 'df8f480d'],
    [2, 'eb0c40b2'],
  ])('seed %i gives the same New Game world without communities after 3000 ticks', { timeout: 180_000 }, (seed, expected) => {
    expect(v23RunHash(seed, 3000, false)).toBe(expected)
  })

  // Retaken for D-115: humans form groups; without `communities` the old hashes match.
  // Retake, and say why, when New Game behaviour changes.
  it.each([
    [1, '274c678c'],
    [2, 'f8a2f5b9'],
  ])('seed %i gives the same New Game world with trait drift after 3000 ticks', { timeout: 180_000 }, (seed, expected) => {
    expect(v23RunHash(seed, 3000)).toBe(expected)
  })

  // Taken when the edges were joined (D-075). Retake, and say why, when New Game behaviour changes.
  it.each([
    [1, '87cc10a9'],
    [2, '580f3245'],
  ])('seed %i gives an older joined New Game world the same after 1500 ticks', { timeout: 60_000 }, (seed, expected) => {
    expect(joinedRunHash(seed, 1500, false)).toBe(expected)
  })

  // Retaken for D-080 (solid shelters, one human per work tile) and D-082 (solid food bushes).
  it.each([
    [1, '2e60150e'],
    [2, 'c22f96a2'],
  ])('seed %i gives the same joined New Game world after 1500 ticks', { timeout: 60_000 }, (seed, expected) => {
    expect(joinedRunHash(seed, 1500, true)).toBe(expected)
  })

  // Taken when wolves were turned on in New Game (T-043 C4 PR 2); retaken for D-085 (shelter owners and kin beds on). Retake, and say why, when v2.2 behaviour changes.
  it.each([
    [1, 'e36a6553'],
    [2, 'a905f9cc'],
  ])('seed %i gives the same v2.2 New Game world (population and wolves) after 3000 ticks', { timeout: 180_000 }, (seed, expected) => {
    expect(v22RunHash(seed, 3000)).toBe(expected)
  })

  it.each([
    [1, '87bbd34f'],
    [2, '4c69f445'],
  ])('seed %i gives the same world after 1500 ticks as before V2 (after D-054)', (seed, expected) => {
    expect(runHash(seed, 1500)).toBe(expected)
  })

  // Taken on main at 94191ea, before wood existed (T-030a), retaken for T-030b: the whole world, knowledge on.
  it.each([
    [1, '4350ff0c'],
    [2, 'b4a52ea9'],
    [7, '7493679'],
  ])('seed %i with the default config gives the same world after 3000 ticks as before wood', (seed, expected) => {
    expect(defaultRunHash(seed, 3000)).toBe(expected)
  })
})
