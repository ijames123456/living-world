import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { LoggedEvent } from '../../src/app/store'
import type { SimEvent } from '../../src/simulation/engine/types'
import { EventLog } from '../../src/ui/EventLog'
import { EVENT_GROUPS, filterEvents, groupOf, involves, isSevere, toggleGroup, type EventGroup } from '../../src/ui/eventGroups'

const at = { tick: 1 }
const died = { ...at, actors: ['a'], type: 'human.died', data: { cause: 'hunger', ageDays: 3 } } as unknown as SimEvent
const ate = { ...at, actors: ['a'], type: 'human.ate', data: { hunger: 5 } } as unknown as SimEvent
const met = { ...at, actors: ['a', 'b'], type: 'human.met', data: {} } as unknown as SimEvent
const creator = { ...at, actors: [], type: 'creator.food_set', data: {} } as unknown as SimEvent

/** Expected group of EVERY event type. A new SimEvent type fails typecheck until it is listed. */
const EXPECTED_GROUP: Record<SimEvent['type'], EventGroup> = {
  'human.need_critical': 'body',
  'human.discovered': 'body',
  'human.ate': 'body',
  'human.drank': 'body',
  'human.rested': 'body',
  'human.found_empty': 'body',
  'human.met': 'social',
  'human.invited': 'social',
  'human.declined': 'social',
  'human.conversation_started': 'social',
  'human.shared_knowledge': 'social',
  'human.confirmed_knowledge': 'social',
  'human.conversed': 'social',
  'human.shared_food': 'social',
  'human.shelter_granted': 'social',
  'human.shelter_refused': 'social',
  'human.shelter_turned_away': 'social',
  'human.founded_group': 'social',
  'human.joined_group': 'social',
  'human.split_group': 'social',
  'human.left_group': 'social',
  'human.hunted': 'life',
  'human.attacked': 'life',
  'human.born': 'life',
  'human.died': 'life',
  'world.extinct': 'life',
  'structure.built': 'life',
  'creator.food_placed': 'creator',
  'creator.food_set': 'creator',
  'creator.human_moved': 'creator',
  'creator.need_set': 'creator',
  'creator.trait_set': 'creator',
  'creator.human_added': 'creator',
  'creator.human_removed': 'creator',
}

const SEVERE = ['human.died', 'human.need_critical', 'world.extinct']
const TYPES = Object.keys(EXPECTED_GROUP) as SimEvent['type'][]
const eventOf = (type: SimEvent['type']) => ({ ...at, actors: ['a'], type, data: {} }) as unknown as SimEvent

describe('event groups', () => {
  it.each(TYPES)('puts %s in its group', (type) => {
    expect(groupOf(eventOf(type))).toBe(EXPECTED_GROUP[type])
  })

  it('treats exactly death, critical need and extinction as severe', () => {
    expect(TYPES.filter((type) => isSevere(eventOf(type))).toSorted((x, y) => x.localeCompare(y))).toEqual(SEVERE.toSorted((x, y) => x.localeCompare(y)))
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

  it('toggles a group without changing the old set', () => {
    const all: ReadonlySet<EventGroup> = new Set(EVENT_GROUPS)
    const off = toggleGroup(all, 'social')
    expect(off.has('social')).toBe(false)
    expect(all.has('social')).toBe(true)
    expect(toggleGroup(off, 'social')).toEqual(all)
  })
})

describe('EventLog component', () => {
  const noop = () => undefined
  const logged = (id: number, event: SimEvent) => ({ ...event, id }) as LoggedEvent
  const events = [logged(0, ate), logged(1, met)]
  const render = (active: Set<EventGroup>, selectedId?: string | null) =>
    renderToStaticMarkup(createElement(EventLog, { events, names: { a: 'Ann', b: 'Bob' }, selectedId, active, onToggle: noop }))

  it('says so when every group is off', () => {
    const html = render(new Set())
    expect(html).toContain('ไม่มีเหตุการณ์ในกลุ่มที่เลือก')
    expect(html).not.toContain('<li')
  })

  it('does not say so when a group is on', () => {
    expect(render(new Set(['body']))).not.toContain('ไม่มีเหตุการณ์ในกลุ่มที่เลือก')
  })

  it('marks only the rows of the selected human', () => {
    const html = render(new Set(EVENT_GROUPS), 'b')
    expect(html.match(/border-accent/g)).toHaveLength(1)
    expect(html.match(/เลือกอยู่/g)).toHaveLength(1)
    expect(html.indexOf('เลือกอยู่')).toBeGreaterThan(html.indexOf('ได้พบกับ'))
  })

  it('marks nothing without a selection', () => {
    const html = render(new Set(EVENT_GROUPS), null)
    expect(html).not.toContain('border-accent')
    expect(html).not.toContain('เลือกอยู่')
  })
})
