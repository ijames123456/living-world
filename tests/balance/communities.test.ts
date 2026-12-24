import { describe, expect, it } from 'vitest'
import { countEvents, finishFates, measureRun, trackFates, memberPairs, plainHash, sampleDay, configFor, type DaySample, type RunResult, type RunSpec } from './communities'
import { judgeArms, median, permutationP, rowC2, rowC3, rowC4, rowC5, rowC6, rowC7, rowsC10, rowsC8, survival } from './communitiesGate'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { listHumans } from '../../src/simulation/selectors'

const SPEC: RunSpec = { seed: 1, preset: 'normal', arm: 'on', founders: 6, ticks: 43_200 }

function day(over: Partial<DaySample> = {}): DaySample {
  return { day: 30, living: 20, groupSizes: [], believed: 0, trueBeliefs: 0, believedFirst: 0, trueFirst: 0, believedDead: 0, pairs: { sum: 0, count: 0 }, homePairs: { sum: 0, count: 0 }, ...over }
}

function run(over: Partial<RunResult> = {}, sample: Partial<DaySample> = {}): RunResult {
  return {
    spec: SPEC,
    hash: '',
    deaths: { old_age: 0, hunger: 0, thirst: 0, wolf: 0, removed: 0 },
    births: 0,
    aliveAtEnd: 0,
    conversations: 0,
    completedConversations: 0,
    humanDays: 100,
    told: { direct: 0, secondHand: 0 },
    confirmed: { direct: 0, secondHand: 0 },
    relayFates: { confirmed: 0, refuted: 0, replaced: 0, expired: 0, evicted: 0, holderDied: 0, pending: 0 },
    groups: { founded: 0, joined: 0, split: 0, lost: 0, cold: 0, moved: 0 },
    firstGroupTick: null,
    days: [day(sample)],
    hourlyPairs: { sum: 0, count: 0 },
    ...over,
  }
}

const hungry = (hunger: number, seed = 1) => run({ spec: { ...SPEC, seed }, deaths: { old_age: 5, hunger, thirst: 0, wolf: 5, removed: 0 } })

describe('communities observer', () => {
  it.each(['off', 'on', 'settle'] as const)('does not change the world (%s)', (arm) => {
    const spec: RunSpec = { ...SPEC, arm, ticks: 1500 }
    expect(measureRun(spec).hash).toBe(plainHash(spec))
  })

  it('sets the communities block by arm', () => {
    expect(configFor({ ...SPEC, arm: 'off' }).sim!.communities).toBeUndefined()
    expect(configFor({ ...SPEC, arm: 'on' }).sim!.communities!.settle).toBe(false)
    expect(configFor({ ...SPEC, arm: 'settle' }).sim!.communities!.settle).toBe(true)
  })

  it('reads groups, beliefs and distances from the memories', () => {
    const world = createWorld(configFor(SPEC))
    const [a, b, c, d] = listHumans(world)
    const believe = (human: typeof a, id: string, members: Record<string, { tick: number; fromId?: string }>) => {
      human!.memory.group = { id, sinceTick: 0, home: { x: 0, y: 0 }, members }
    }
    // a and b hold g1. b wrongly believes in c, who holds g2, and in someone dead.
    believe(a, 'x:1', { [b!.id]: { tick: 1 } })
    believe(b, 'x:1', { [a!.id]: { tick: 1 }, [c!.id]: { tick: 1, fromId: a!.id }, gone: { tick: 1 } })
    believe(c, 'y:1', { [d!.id]: { tick: 1 } })
    a!.position = { x: 1, y: 1 }
    b!.position = { x: world.map.width - 1, y: 4 }
    expect(sampleDay(world)).toMatchObject({ living: 6, groupSizes: [2, 1], believed: 5, trueBeliefs: 2, believedFirst: 4, trueFirst: 2, believedDead: 1 })
    // The edges join, so the pair is 2 columns and 3 rows apart.
    expect(memberPairs(world)).toEqual({ sum: 3, count: 1 })
  })

  it('counts events', () => {
    const result = run()
    countEvents(result, [
      { tick: 5, actors: ['a', 'b'], type: 'human.founded_group', data: { groupId: 'a:5' } },
      { tick: 6, actors: ['a'], type: 'human.left_group', data: { groupId: 'a:5', reason: 'cold' } },
      { tick: 6, actors: ['a', 'b'], type: 'human.shared_knowledge', data: { what: 'food', secondHand: true } },
      { tick: 6, actors: ['a', 'b'], type: 'human.shared_knowledge', data: { what: 'food' } },
      { tick: 7, actors: ['b', 'a'], type: 'human.confirmed_knowledge', data: { what: 'food', secondHand: true } },
      { tick: 7, actors: ['a'], type: 'human.died', data: { cause: 'thirst', ageDays: 3 } },
    ])
    expect(result).toMatchObject({ firstGroupTick: 5, told: { direct: 1, secondHand: 1 }, confirmed: { direct: 0, secondHand: 1 } })
    expect(result.groups).toMatchObject({ founded: 1, cold: 1 })
    expect(result.deaths.thirst).toBe(1)
  })
})

describe('communities gate', () => {
  it('takes the median', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
    expect(() => median([])).toThrow()
  })

  it('C2 counts seeds with a group of three, worlds without humans included', () => {
    const three = run({}, { groupSizes: [3, 2] })
    expect(rowC2([three, three, three, run({}, { living: 0 })])).toMatchObject({ value: '75.0%', verdict: 'pass' })
    expect(rowC2([three, run({}, { groupSizes: [2, 2] })]).verdict).toBe('fail')
  })

  it('C3 leaves out seeds with fewer than 12 living', () => {
    const small = run({}, { living: 11, groupSizes: [11] })
    expect(rowC3([small, run({}, { living: 12, groupSizes: [6] })])).toMatchObject({ value: '50.0%', verdict: 'pass' })
    expect(rowC3([run({}, { living: 20, groupSizes: [13] })]).verdict).toBe('fail')
    expect(rowC3([small]).verdict).toBe('no data')
  })

  it('C4 pools over days and seeds', () => {
    const runs = [run({}, { believed: 10, trueBeliefs: 9 }), run({}, { believed: 10, trueBeliefs: 3 })]
    expect(rowC4(runs)).toMatchObject({ value: '60.0%', verdict: 'pass' })
    expect(rowC4([run()]).verdict).toBe('no data')
  })

  it('C5 compares pooled mean distances', () => {
    const at = (sum: number, count: number) => run({}, { pairs: { sum, count } })
    expect(rowC5([at(90, 10)], [at(100, 10)]).verdict).toBe('pass')
    expect(rowC5([at(91, 10)], [at(100, 10)]).verdict).toBe('fail')
    expect(rowC5([at(0, 0)], [at(100, 10)]).verdict).toBe('no data')
  })

  it('C6 divides confirmed by told and is only reported', () => {
    const facts = (confirmed: number, told: number) => run({ told: { direct: 9, secondHand: told }, confirmed: { direct: 1, secondHand: confirmed } })
    expect(rowC6([facts(1, 10), facts(0, 10)])).toMatchObject({ value: '5.0%', verdict: 'reported' })
    expect(rowC6([facts(0, 10)]).verdict).toBe('reported')
    expect(rowC6([facts(0, 0)]).verdict).toBe('no data')
  })

  it('C7 fails only when higher and unlikely by chance', () => {
    const seeds = Array.from({ length: 10 }, (_, i) => i)
    const off = seeds.map(() => hungry(1))
    expect(rowC7(seeds.map(() => hungry(2)), off).verdict).toBe('fail')
    expect(rowC7(seeds.map((i) => hungry(i === 0 ? 2 : 1)), off).verdict).toBe('pass')
    expect(rowC7(seeds.map(() => hungry(0)), off).verdict).toBe('pass')
  })

  it('the permutation test is repeatable and one-sided', () => {
    const up = [1, 1, 1, 1, 1, 1]
    expect(permutationP(up)).toBe(permutationP(up))
    // Only all six kept signs reach 6: 1 in 64.
    expect(permutationP(up)).toBeCloseTo(1 / 64, 2)
    expect(permutationP(up.map((d) => -d))).toBe(1)
  })

  it('C8 extends once, then decides', () => {
    expect([0.84, 0.85, 0.94, 0.95].map((r) => survival(r, 1, 40))).toEqual(['fail', 'extend', 'extend', 'pass'])
    expect([0.89, 0.9].map((r) => survival(r, 1, 80))).toEqual(['fail', 'pass'])
    expect(survival(1, 0, 40)).toBe('no data')
    const rows = rowsC8([run({ births: 9, aliveAtEnd: 10, conversations: 1 })], [run({ births: 10, aliveAtEnd: 10, conversations: 10 })])
    expect(rows.map((r) => r.verdict)).toEqual(['extend', 'pass', 'fail'])
  })

  it('refuses arms with other seeds', () => {
    expect(() => judgeArms({ off: [hungry(1, 1)], on: [hungry(1, 2)] })).toThrow('same seeds')
    expect(() => judgeArms({ off: [hungry(1)], on: [hungry(1)], settle: [] })).toThrow('same seeds')
    expect(judgeArms({ off: [hungry(1)], on: [hungry(1)] }).map((r) => r.id)).toEqual(['C2', 'C3', 'C4', 'C6', 'C7', 'C8a', 'C8b', 'C8c'])
  })

  it('leaves C2 to C4 unjudged on hard', () => {
    const arms = { off: [hungry(1)], on: [hungry(1)] }
    expect(judgeArms(arms, 'hard').slice(0, 3).map((r) => r.verdict)).toEqual(['reported', 'reported', 'reported'])
    expect(judgeArms(arms, 'hard').find((r) => r.id === 'C7')!.verdict).toBe('pass')
  })

  it('counts a confirmed second-hand fact once, not as refuted', () => {
    const world = createWorld({ seed: 1 })
    const holder = listHumans(world)[0]!
    const pos = { x: 1, y: 1 }
    holder.memory.tiles[pos.y * world.map.width + pos.x] = 'grass' as never
    const fact = { kind: 'food', pos, placeId: 'p', fromId: 'f', heardTick: 0, seenTick: 0, confidence: 1, sourceId: 's' } as never
    const result = run({ told: { direct: 0, secondHand: 1 }, confirmed: { direct: 0, secondHand: 1 } })
    result.relayFates = { confirmed: 0, refuted: 0, replaced: 0, expired: 0, evicted: 0, holderDied: 0, pending: 0 }

    trackFates(result.relayFates, world, new Map([['k', { humanId: holder.id, key: 'food:p', fact }]]), new Map())
    finishFates(result, 0)

    expect(result.relayFates).toEqual({ confirmed: 1, refuted: 0, replaced: 0, expired: 0, evicted: 0, holderDied: 0, pending: 0 })
  })

  it('C10 compares groups at day 20 and deaths per human-day', () => {
    const at20 = (sizes: number[], hunger: number) => run({ deaths: { old_age: 0, hunger, thirst: 0, wolf: 0, removed: 0 } }, { day: 20, groupSizes: sizes })
    expect(rowsC10([at20([2, 2, 1], 1)], [at20([], 1)]).map((r) => r.verdict)).toEqual(['pass', 'pass'])
    expect(rowsC10([at20([2, 2], 2)], [at20([], 1)]).map((r) => r.verdict)).toEqual(['fail', 'fail'])
  })
})
