import { describe, expect, it } from 'vitest'
import { EVENT_GROUPS, filterEvents, groupOf, involves, isSevere, type EventGroup } from '../../src/ui/eventGroups'
import type { SimEvent } from '../../src/simulation/engine/types'

const at = { tick: 1 }
const died = { ...at, actors: ['a'], type: 'human.died', data: { cause: 'hunger', ageDays: 3 } } as unknown as SimEvent
const ate = { ...at, actors: ['a'], type: 'human.ate', data: { hunger: 5 } } as unknown as SimEvent
const met = { ...at, actors: ['a', 'b'], type: 'human.met', data: {} } as unknown as SimEvent
const creator = { ...at, actors: [], type: 'creator.food_set', data: {} } as unknown as SimEvent
const critical = { ...at, actors: ['b'], type: 'human.need_critical', data: { need: 'thirst' } } as unknown as SimEvent

describe('event groups', () => {
  it('classifies events into body, social, life and creator', () => {
    expect([ate, met, died, creator].map(groupOf)).toEqual(['body', 'social', 'life', 'creator'])
  })

  it('marks death, critical need and extinction as severe only', () => {
    const extinct = { ...at, actors: [], type: 'world.extinct', data: {} } as unknown as SimEvent
    expect([died, critical, extinct].every(isSevere)).toBe(true)
    expect([ate, met, creator].some(isSevere)).toBe(false)
  })

  it('filters by active groups and keeps order', () => {
    const all = [ate, met, died, creator]
    expect(filterEvents(all, new Set<EventGroup>(EVENT_GROUPS))).toEqual(all)
    expect(filterEvents(all, new Set<EventGroup>(['social', 'creator']))).toEqual([met, creator])
    expect(filterEvents(all, new Set<EventGroup>())).toEqual([])
  })

  it('finds events of the selected human', () => {
    expect(involves(met, 'b')).toBe(true)
    expect(involves(ate, 'b')).toBe(false)
    expect(involves(ate, null)).toBe(false)
  })
})
