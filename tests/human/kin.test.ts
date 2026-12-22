import { describe, expect, it } from 'vitest'
import type { Human, LifeRecord, WorldState } from '../../src/simulation/engine/types'
import { areKin, coParentIndex, hasLivingKin } from '../../src/simulation/human/kin'

function record(id: string, motherId: string | null = null, fatherId: string | null = null): LifeRecord {
  return {
    id,
    name: id,
    sex: 'female',
    colour: 0,
    archetype: 'settler',
    generation: 1,
    motherId,
    fatherId,
    bornTick: 0,
    diedTick: null,
    cause: null,
  }
}

function recordsOf(...list: LifeRecord[]): Record<string, LifeRecord> {
  return Object.fromEntries(list.map((entry) => [entry.id, entry]))
}

// aunt is a sibling of m, so kin to m but not to m's children. gm and gf have m; m and f have kid1 and kid2; m and g have half; kid1 and p have grandkid.
const records = recordsOf(
  record('gm'),
  record('gf'),
  record('m', 'gm', 'gf'),
  record('f'),
  record('g'),
  record('aunt', 'gm', 'gf'),
  record('cousin', 'aunt', 'x'),
  record('kid1', 'm', 'f'),
  record('kid2', 'm', 'f'),
  record('half', 'm', 'g'),
  record('p'),
  record('grandkid', 'kid1', 'p'),
  record('stranger'),
)

describe('areKin (SHELTER_ACCESS.md 8.1)', () => {
  it('counts parent and child, both ways', () => {
    expect(areKin(records, 'kid1', 'm')).toBe(true)
    expect(areKin(records, 'm', 'kid1')).toBe(true)
    expect(areKin(records, 'f', 'kid1')).toBe(true)
  })

  it('counts grandparent and grandchild, both ways', () => {
    expect(areKin(records, 'kid1', 'gm')).toBe(true)
    expect(areKin(records, 'gf', 'kid2')).toBe(true)
    expect(areKin(records, 'grandkid', 'm')).toBe(true)
    expect(areKin(records, 'm', 'grandkid')).toBe(true)
  })

  it('counts full siblings and half siblings', () => {
    expect(areKin(records, 'kid1', 'kid2')).toBe(true)
    expect(areKin(records, 'kid1', 'half')).toBe(true)
    expect(areKin(records, 'half', 'kid1')).toBe(true)
  })

  it('counts two humans who share a child', () => {
    expect(areKin(records, 'm', 'f')).toBe(true)
    expect(areKin(records, 'f', 'm')).toBe(true)
    expect(areKin(records, 'kid1', 'p')).toBe(true)
  })

  it('does not count self, aunts, cousins, great-grandparents or strangers', () => {
    expect(areKin(records, 'm', 'm')).toBe(false)
    expect(areKin(records, 'kid1', 'aunt')).toBe(false)
    expect(areKin(records, 'kid1', 'cousin')).toBe(false)
    expect(areKin(records, 'grandkid', 'gm')).toBe(false)
    expect(areKin(records, 'f', 'g')).toBe(false)
    expect(areKin(records, 'kid1', 'stranger')).toBe(false)
  })

  it('counts a dead relative: the record is kept after death', () => {
    const dead = { ...records, m: { ...records.m!, diedTick: 10, cause: 'old_age' as const } }
    expect(areKin(dead, 'kid1', 'm')).toBe(true)
  })

  it('has no parents for a missing record, but the other side can still match', () => {
    expect(areKin(records, 'ghost', 'stranger')).toBe(false)
    expect(areKin(records, 'kid1', 'ghost')).toBe(false)
    expect(areKin(recordsOf(record('kid', 'ghost', null)), 'kid', 'ghost')).toBe(true)
  })

  it('treats founders as kin only to their own descendants', () => {
    expect(areKin(records, 'gm', 'gf')).toBe(true)
    expect(areKin(records, 'gm', 'stranger')).toBe(false)
  })
})

function worldWith(livingIds: string[], withPopulation = true): Pick<WorldState, 'humans' | 'population'> {
  const humans = Object.fromEntries(livingIds.map((id) => [id, { id } as Human]))
  return { humans, population: withPopulation ? ({ records } as WorldState['population']) : undefined }
}

describe('hasLivingKin', () => {
  it('is true when a living human is kin', () => {
    expect(hasLivingKin(worldWith(['kid1']), 'm')).toBe(true)
  })

  it('is false when every kin is dead, even if strangers live', () => {
    expect(hasLivingKin(worldWith(['stranger', 'cousin']), 'm')).toBe(false)
  })

  it('does not count the human itself', () => {
    expect(hasLivingKin(worldWith(['m']), 'm')).toBe(false)
  })

  it('is false without a population', () => {
    expect(hasLivingKin(worldWith(['kid1'], false), 'm')).toBe(false)
  })
})

describe('coParentIndex (SHELTER_ACCESS.md 9.11 item 1)', () => {
  it('gives the same answer as the scan for every pair', () => {
    const index = coParentIndex(records)
    const ids = Object.keys(records)
    for (const a of ids) {
      for (const b of ids) expect(areKin(records, a, b, index), `${a} ${b}`).toBe(areKin(records, a, b))
    }
  })

  it('links both parents of a child to each other, and nobody else', () => {
    const index = coParentIndex(records)
    expect(index.get('m')?.has('f')).toBe(true)
    expect(index.get('f')?.has('m')).toBe(true)
    expect(index.get('m')?.has('g')).toBe(true)
    expect(index.get('kid2')).toBeUndefined()
  })

  it('hasLivingKin takes the index too', () => {
    const world = { humans: { f: { id: 'f' } as Human }, population: { records } } as unknown as WorldState
    expect(hasLivingKin(world, 'm', coParentIndex(records))).toBe(true)
  })
})
