import { describe, expect, it } from 'vitest'
import { normalizeOptions, PRESETS, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { applyCommands } from '../../src/simulation/engine/commands'
import { TRAIT_DRIFT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Human, SimEvent, Traits, WorldState } from '../../src/simulation/engine/types'
import { baseTraits } from '../../src/simulation/human/createHumans'
import { traitDriftSystem } from '../../src/simulation/human/traitDrift'
import { actsLike, listHumans } from '../../src/simulation/selectors'
import { liveRun, replay } from './commandScript'

function driftSim(): SimConfig {
  const sim = toSimConfig(normalizeOptions({ ...PRESETS.normal }))
  delete sim.wolves
  sim.traitDrift = { ...TRAIT_DRIFT_CONFIG }
  return sim
}

/** A drift world at tick 1 (no daily return) with two humans whose traits are all 0.5. */
function setup() {
  const world = createWorld({ seed: 4, sim: driftSim() })
  world.tick = 1
  const [a, b] = listHumans(world) as [Human, Human]
  for (const human of [a, b]) {
    for (const trait of Object.keys(human.personality) as (keyof Traits)[]) human.personality[trait] = 0.5
    human.innate = { ...human.personality }
  }
  return { world, a, b }
}

const event = (type: SimEvent['type'], actors: string[], data: object = {}) =>
  ({ tick: 1, type, actors, data }) as SimEvent

/** The traits that moved, rounded. */
const shifts = (human: Human) =>
  Object.fromEntries(
    (Object.keys(human.personality) as (keyof Traits)[])
      .map((trait) => [trait, Math.round((human.personality[trait] - human.innate![trait]) * 1e6) / 1e6] as const)
      .filter(([, shift]) => shift !== 0),
  )

describe('trait drift rules (D-091 step 2)', () => {
  it.each<[SimEvent['type'], object, object]>([
    ['human.hunted', {}, { courage: 0.03, diligence: 0.01 }],
    ['human.attacked', {}, { courage: -0.06, caution: 0.06 }],
    ['human.need_critical', { need: 'hunger' }, { generosity: -0.02, caution: 0.02 }],
    ['human.need_critical', { need: 'thirst' }, { caution: 0.03, curiosity: -0.02 }],
    ['human.need_critical', { need: 'energy' }, {}],
    ['structure.built', {}, { patience: 0.05, diligence: 0.03 }],
    ['human.found_empty', {}, { patience: -0.015 }],
    ['human.discovered', { what: 'water' }, { curiosity: 0.02 }],
    ['human.discovered', { what: 'shelter' }, { curiosity: 0.02 }],
    ['human.discovered', { what: 'food' }, {}],
    ['human.ate', { hunger: 100 }, {}],
  ])('changes the actor on %s %j', (type, data, expected) => {
    const { world, a } = setup()
    traitDriftSystem(world, [event(type, [a.id], data)])
    expect(shifts(a)).toEqual(expected)
  })

  it.each<[SimEvent['type'], object, object, object]>([
    ['human.shared_food', {}, { generosity: 0.02 }, { generosity: 0.03 }],
    ['human.conversed', { affinityChange: [2, -1] }, { sociability: 0.025 }, { sociability: -0.02 }],
    ['human.conversed', { affinityChange: [0, 0] }, { sociability: 0.025 }, { sociability: 0.025 }],
    ['human.declined', {}, {}, { sociability: -0.045 }],
  ])('changes each side of %s %j', (type, data, first, second) => {
    const { world, a, b } = setup()
    traitDriftSystem(world, [event(type, [a.id, b.id], data)])
    expect([shifts(a), shifts(b)]).toEqual([first, second])
  })

  it('changes both parents of a birth, not the child', () => {
    const { world, a, b } = setup()
    const child = listHumans(world)[2]!
    const before = { ...child.personality }
    traitDriftSystem(world, [event('human.born', [child.id, a.id, b.id])])
    expect([shifts(a), shifts(b)]).toEqual([{ caution: 0.06 }, { caution: 0.06 }])
    expect(child.personality).toEqual(before)
  })

  it('weakens a push near the limit and applies a push back in full', () => {
    const { world, a } = setup()
    a.personality.courage = 0.65
    traitDriftSystem(world, [event('human.hunted', [a.id])])
    expect(shifts(a).courage).toBe(0.1575)
    traitDriftSystem(world, [event('human.attacked', [a.id])])
    expect(shifts(a).courage).toBe(0.0975)
  })

  it('keeps a shift within maxShift and a trait within 0..1', () => {
    const { world, a } = setup()
    world.config.traitDrift!.gain = 100
    a.personality.courage = a.innate!.courage = 0.95
    traitDriftSystem(world, [event('human.hunted', [a.id])])
    expect(a.personality.courage).toBe(1)
    traitDriftSystem(world, [event('human.attacked', [a.id])])
    expect(shifts(a).courage).toBe(-0.2)
  })

  it('returns part of every shift each day, before that tick’s events', () => {
    const { world, a } = setup()
    a.personality.courage = 0.6
    world.tick = 1440
    traitDriftSystem(world, [])
    expect(shifts(a)).toEqual({ courage: 0.09 })
    traitDriftSystem(world, [event('human.hunted', [a.id])])
    expect(shifts(a).courage).toBe(0.09 * 0.9 + 0.03 * (1 - 0.081 / 0.2))
  })

  it('skips the dead and still applies the later events', () => {
    const { world, a } = setup()
    traitDriftSystem(world, [event('human.hunted', ['human-gone']), event('human.hunted', [a.id])])
    expect(shifts(a)).toEqual({ courage: 0.03, diligence: 0.01 })
  })

  it('does nothing when off', () => {
    const { world, a } = setup()
    delete world.config.traitDrift
    traitDriftSystem(world, [event('human.hunted', [a.id])])
    expect(shifts(a)).toEqual({})
  })

  it('does not read the events of a Creator command', () => {
    const { world, a } = setup()
    const { events } = tick(world, [{ type: 'set_need', humanId: a.id, need: 'hunger', value: 0 }])
    expect(events.some((e) => e.type === 'human.need_critical' && e.actors[0] === a.id)).toBe(true)
    expect(shifts(a).generosity).toBeUndefined()
  })

  it('has set_trait change both values', () => {
    const { world, a } = setup()
    a.personality.courage = 0.6
    applyCommands(world, [{ type: 'set_trait', humanId: a.id, trait: 'courage', value: 0.25 }], [])
    expect([a.personality.courage, a.innate!.courage]).toEqual([0.25, 0.25])
  })
})

describe('actsLike (D-091 step 3)', () => {
  const hunter = baseTraits('hunter')
  const explorer = baseTraits('explorer')
  const of = (innate: Traits | undefined, personality: Traits) =>
    actsLike({ identity: { name: 'A', archetype: 'hunter', appearance: { colour: 0 } }, personality, innate })
  /** `share` of the way from hunter to explorer. */
  const between = (share: number) =>
    Object.fromEntries(
      (Object.keys(hunter) as (keyof Traits)[]).map((t) => [t, hunter[t] + (explorer[t] - hunter[t]) * share]),
    ) as unknown as Traits

  it('names the archetype a human has shifted to', () => {
    expect(of(hunter, explorer)).toBe('explorer')
  })

  it.each<[string, Traits | undefined, Traits]>([
    ['drift is off', undefined, explorer],
    ['it was born nearest to it', explorer, between(2)],
    ['it is back to its own label', explorer, hunter],
    ['no shift is notable', between(0.49), between(0.51)],
  ])('says nothing when %s', (_, innate, personality) => {
    expect(of(innate, personality)).toBeNull()
  })
})

describe('trait drift runs', () => {
  const run = (world: WorldState, ticks: number) => {
    for (let n = 0; n < ticks; n++) tick(world)
    return world
  }
  const drifted = (world: WorldState) => listHumans(world).some((h) => Object.keys(shifts(h)).length > 0)

  it('gives the same world for the same seed, also across a save', () => {
    const whole = run(createWorld({ seed: 7, sim: driftSim() }), 3000)
    const half = run(createWorld({ seed: 7, sim: driftSim() }), 1500)
    const loaded = restoreWorld({ schema: SAVE_SCHEMA, world: JSON.parse(JSON.stringify(half)) })!
    expect(run(loaded, 1500)).toEqual(whole)
    expect(drifted(whole)).toBe(true)
  })

  it('replays a live run with commands', () => {
    const live = liveRun(3, driftSim(), { ticks: 2000, every: 50 })
    expect(replay(3, driftSim(), live.creator, 2000)).toEqual(live)
    expect(drifted(live)).toBe(true)
  })
})
