import { beforeAll, describe, expect, it, vi } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { DEFAULT_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { WorldState } from '../../src/simulation/engine/types'
import type { Activity } from '../../src/simulation/human/activity'
import { createMemory, type Memory } from '../../src/simulation/memory/memory'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import type * as ExploreModule from '../../src/simulation/ai/explore'
import type * as SocialModule from '../../src/simulation/ai/social'
import type * as TargetsModule from '../../src/simulation/ai/targets'
import { createRng } from '../../src/shared/rng/rng'
import type { TilePos } from '../../src/shared/utils/grid'

/**
 * R2-3 (T-046) split `chooseExplorePath`, `answerInvitation` and `buildPlan` into helpers. These
 * hashes were taken on main at cc51117, before the split, so they prove it changed no result.
 * The three functions are wrapped to keep a copy of some real inputs from a running world; the
 * copies are replayed below, also with changed inputs, to reach branches no golden run reaches
 * (no shared search, no reachable tile, an inviter never met, no build site, a failed site).
 */

type ExploreArgs = Parameters<typeof ExploreModule.chooseExplorePath>
type BuildArgs = Parameters<typeof TargetsModule.buildPlan>

const samples = {
  explore: [] as ExploreArgs[],
  answer: [] as DecisionInput[],
  build: [] as BuildArgs[],
}
const calls = { explore: 0, answer: 0, build: 0 }
const MAX_SAMPLES = 40
let sampling = false

vi.mock('../../src/simulation/ai/explore', async (importOriginal) => {
  const actual = await importOriginal<typeof ExploreModule>()
  return {
    ...actual,
    chooseExplorePath: (...args: ExploreArgs) => {
      if (sampling && calls.explore++ % 37 === 0 && samples.explore.length < MAX_SAMPLES) {
        samples.explore.push(structuredClone(args))
      }
      return actual.chooseExplorePath(...args)
    },
  }
})

vi.mock('../../src/simulation/ai/social', async (importOriginal) => {
  const actual = await importOriginal<typeof SocialModule>()
  return {
    ...actual,
    answerInvitation: (input: DecisionInput) => {
      const invited = input.percepts.humans.some((h) => h.activity === 'socialize' && h.targetId === input.self.id)
      if (sampling && invited && calls.answer++ % 2 === 0 && samples.answer.length < MAX_SAMPLES) {
        samples.answer.push(structuredClone(input))
      }
      return actual.answerInvitation(input)
    },
  }
})

vi.mock('../../src/simulation/ai/targets', async (importOriginal) => {
  const actual = await importOriginal<typeof TargetsModule>()
  return {
    ...actual,
    buildPlan: (...args: BuildArgs) => {
      if (sampling && calls.build++ % 7 === 0 && samples.build.length < MAX_SAMPLES) {
        samples.build.push(structuredClone(args))
      }
      return actual.buildPlan(...args)
    },
  }
})

const { chooseExplorePath } = await vi.importActual<typeof ExploreModule>('../../src/simulation/ai/explore')
const { answerInvitation } = await vi.importActual<typeof SocialModule>('../../src/simulation/ai/social')
const { buildPlan } = await vi.importActual<typeof TargetsModule>('../../src/simulation/ai/targets')

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.codePointAt(i)!, 0x01000193)
  return (h >>> 0).toString(16)
}

/** Left out of the hashes as in `golden.test.ts`, so the v2.2 hash at 3000 ticks is its golden hash. */
const LEFT_OUT = new Set(['creator', 'builderId', 'level'])

/** Hashes of the world at each tick in `at`; the Creator log and shelter owner data left out. */
function runHashes(world: WorldState, at: readonly number[]): string[] {
  const hashes: string[] = []
  for (let i = 1; i <= at.at(-1)!; i++) {
    tick(world)
    if (at.includes(i)) hashes.push(hash(JSON.stringify(world, (key, value: unknown) => (LEFT_OUT.has(key) ? undefined : value))))
  }
  return hashes
}

const v22World = (seed: number) => createWorld({ seed, sim: toSimConfig(normalizeOptions({ seed })) })

/** The v2.2 world with heard places on, so explore is pulled by lures. */
function knowledgeWorld(seed: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed }))
  sim.social.knowledge.enabled = true
  sim.social.knowledge.minConfidence = 0
  return createWorld({ seed, sim })
}

const KINDS: Activity['kind'][] = ['idle', 'explore', 'gather', 'gather_wood', 'eat', 'drink', 'rest', 'socialize', 'converse', 'build']

/** Explore samples replayed as taken, without the shared search, and with a lure. */
function replayExplore(): string {
  const out: unknown[] = []
  for (const sample of samples.explore) {
    const [size, memory, from, personality, rng, config, options] = structuredClone(sample)
    const asTaken = structuredClone(rng)
    out.push(chooseExplorePath(size, memory, from, personality, asTaken, config, options), asTaken)
    const plain = structuredClone(rng)
    out.push(chooseExplorePath(size, memory, from, personality, plain, config), plain)
    const lured = structuredClone(rng)
    const lure = { pos: { x: (from.x + 9) % size.width, y: from.y }, confidence: 0.7 }
    out.push(chooseExplorePath(size, memory, from, personality, lured, config, { lure }), lured)
  }
  return hash(JSON.stringify(out))
}

/** Answer samples replayed as taken, with each activity kind, urgent, and an inviter never met. */
function replayAnswer(): string {
  const out: unknown[] = []
  for (const sample of samples.answer) {
    const input = structuredClone(sample)
    out.push(answerInvitation(input), input.rng)
    const inviter = input.percepts.humans.find((h) => h.activity === 'socialize' && h.targetId === input.self.id)
    for (const kind of KINDS) {
      for (const seeking of [false, true]) {
        const activity = { ...input.self.activity, kind, seeking, targetId: inviter?.id ?? null }
        const changed = { ...input, rng: structuredClone(sample.rng), self: { ...input.self, activity } }
        out.push(answerInvitation(changed), changed.rng)
      }
    }
    const strangers = structuredClone(sample)
    strangers.memory = { ...strangers.memory, humans: {} }
    out.push(answerInvitation(strangers), strangers.rng)
    const urgent = structuredClone(sample)
    urgent.self = { ...urgent.self, status: { ...urgent.self.status, critical: ['thirst'] } }
    out.push(answerInvitation(urgent), urgent.rng)
  }
  return hash(JSON.stringify(out))
}

/** Build samples replayed as taken, out of a decision, without wood, far anchors, failed sites. */
function replayBuild(): string {
  const out: unknown[] = []
  for (const sample of samples.build) {
    const [input, anchors] = structuredClone(sample)
    const plan = buildPlan(input, anchors)
    out.push(plan)
    out.push(buildPlan({ ...input, self: { ...input.self, inventory: { ...input.self.inventory, wood: 0 } } }, anchors))
    const rich = { ...input, self: { ...input.self, inventory: { ...input.self.inventory, wood: 99 } } }
    const site = buildPlan(rich, anchors)?.target
    if (site) {
      const failedX = { ...rich.memory, blockedSites: [{ x: site.x, y: site.y + 1 }, { ...site }] }
      out.push(buildPlan({ ...rich, memory: failedX }, anchors))
    }
    const far: TilePos[] = [{ x: 0, y: 0 }]
    const unknown: Memory = { ...rich.memory, tiles: rich.memory.tiles.map(() => null), places: {} }
    out.push(buildPlan({ ...rich, memory: unknown }, far))
    out.push(buildPlan({ ...rich, memory: { ...unknown, origin: { ...rich.self.position } } }, far))
    out.push(buildPlan({ ...rich, memory: { ...rich.memory, origin: { ...rich.self.position }, places: {} } }, far))
  }
  return hash(JSON.stringify(out))
}

/**
 * What the samples above leave out: two inviters at once, a known shelter to keep clear of, shelters
 * that are not solid, and no birthplace when no site is found.
 */
function replayRest(): string {
  const out: unknown[] = []
  for (const sample of samples.answer) {
    const input = structuredClone(sample)
    const inviter = input.percepts.humans.find((h) => h.activity === 'socialize' && h.targetId === input.self.id)!
    const twin = { ...inviter, id: `${inviter.id}0` }
    input.percepts = { ...input.percepts, humans: [twin, ...input.percepts.humans] }
    out.push(answerInvitation(input), input.rng)
  }
  for (const sample of samples.build) {
    const [input, anchors] = structuredClone(sample)
    const rich = { ...input, self: { ...input.self, inventory: { ...input.self.inventory, wood: 99 } } }
    const { x, y } = rich.self.position
    const shelter = { kind: 'shelter' as const, pos: { x: x + 2, y }, size: 3, lastSeenTick: 0 }
    const sheltered = { ...rich.memory, places: { ...rich.memory.places, 'shelter-r2': shelter } }
    out.push(buildPlan({ ...rich, memory: sheltered }, anchors))
    out.push(buildPlan({ ...rich, config: { ...rich.config, solidShelters: false } }, anchors))
    const unknown: Memory = { ...rich.memory, tiles: rich.memory.tiles.map(() => null) }
    delete unknown.origin
    out.push(buildPlan({ ...rich, memory: unknown }, [{ x: 0, y: 0 }]))
  }
  return hash(JSON.stringify(out))
}

/** A small hand-made memory: one grass tile and nothing else known. */
function islandExplore(): string {
  const size = { width: 8, height: 8, wrap: false }
  const memory = createMemory(64)
  memory.tiles[9] = 'grass'
  const rng = createRng(3)
  const traits = { curiosity: 0.5, sociability: 0.8, diligence: 0.5, caution: 0.5, courage: 0.5, generosity: 0.5, patience: 0.5 }
  return JSON.stringify([chooseExplorePath(size, memory, { x: 1, y: 1 }, traits, rng, DEFAULT_CONFIG), rng])
}

// D-092 (letter names) retook the hashes: with number names put back, the old ones still pass.
describe('same results after the R2-3 split of the ai functions', () => {
  let seed1Hashes: string[] = []

  // The seed 1 run is the one that takes the samples, so every replay test below can run alone.
  beforeAll(() => {
    sampling = true
    try {
      seed1Hashes = runHashes(v22World(1), [500, 1500, 3000])
    } finally {
      sampling = false
    }
  }, 120_000)

  it('gives the same v2.2 worlds, seed 1', () => {
    // The last one is the golden v2.2 hash for seed 1: the wrappers change nothing in the run.
    expect(seed1Hashes).toEqual(['c4a77363', 'fb09d9c9', 'e36a6553'])
  })

  it('gives the same v2.2 world with heard places, seed 2', { timeout: 120_000 }, () => {
    expect(runHashes(knowledgeWorld(2), [500, 1000])).toEqual(['5efc3e45', '8a7be4cc'])
  })

  it('gives the same default world, seed 7', { timeout: 120_000 }, () => {
    expect(runHashes(createWorld({ seed: 7 }), [1500])).toEqual(['e6cca58a'])
  })

  it('took enough samples', () => {
    expect([samples.explore.length, samples.answer.length, samples.build.length]).toEqual([40, 25, 40])
  })

  it('gives the same explore paths', () => {
    expect([replayExplore(), hash(islandExplore())]).toEqual(['e1e32fc4', '2bb92158'])
  })

  it('gives the same answers', () => {
    expect(replayAnswer()).toBe('3e5c7e1f')
  })

  it('gives the same build plans', () => {
    expect(replayBuild()).toBe('15f1b724')
  })

  it('gives the same results on the inputs the samples leave out', () => {
    expect(replayRest()).toBe('6bd4f7ad')
  })
})
