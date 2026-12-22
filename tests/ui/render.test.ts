import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HumanView, LoggedEvent } from '../../src/app/store'
import type { Experience, LifeRecord, Traits } from '../../src/simulation/engine/types'
import { baseTraits } from '../../src/simulation/human/createHumans'
import type { WorldSummary } from '../../src/simulation/worldStatus'
import { CreatorPanel } from '../../src/ui/CreatorPanel'
import { EventLog } from '../../src/ui/EventLog'
import { EVENT_GROUPS } from '../../src/ui/eventGroups'
import { HumanInspector, type TabId } from '../../src/ui/HumanInspector'
import { ARCHETYPE_LABELS, TRAIT_LABELS } from '../../src/ui/labels'
import { WorldStatus } from '../../src/ui/WorldStatus'

// Characterization tests for T-046 R1b: the markup must not change when the UI is split.
// T-048 redesigned the Inspector and Creator on purpose and regenerated their snapshots.
// The views are written by hand, so a simulation change cannot break these snapshots.

const NAMES = { a: 'Ann', b: 'Bob', c: 'Cay' }
const noop = () => undefined

const EXPERIENCES: Experience[] = [
  { tick: 1, type: 'discovered', what: 'water' },
  { tick: 2, type: 'ate' },
  { tick: 3, type: 'drank' },
  { tick: 4, type: 'found_empty', placeId: 'tree-1' },
  { tick: 5, type: 'found_empty', placeId: 'bush-1' },
  { tick: 6, type: 'conversed', withId: 'b', affinityChange: 4 },
  { tick: 7, type: 'conversed', withId: 'b', affinityChange: -3 },
  { tick: 8, type: 'declined', withId: 'b' },
  { tick: 9, type: 'was_declined', withId: 'c' },
  { tick: 10, type: 'gave_food', withId: 'b' },
  { tick: 11, type: 'received_food', withId: 'zz' },
  { tick: 12, type: 'granted_shelter', withId: 'b', placeId: 's1' },
  { tick: 13, type: 'was_granted_shelter', withId: 'b', placeId: 's1' },
  { tick: 14, type: 'refused_shelter', withId: 'b', placeId: 's1' },
  { tick: 15, type: 'was_refused_shelter', withId: 'b', placeId: 's1' },
  { tick: 16, type: 'hunted' },
  { tick: 17, type: 'attacked', withId: 'w1' },
  { tick: 18, type: 'child_born', withId: 'c' },
  { tick: 19, type: 'heard', fromId: 'b', what: 'food' },
  { tick: 20, type: 'heard_confirmed', fromId: 'b', what: 'shelter' },
  { tick: 21, type: 'heard_wrong', fromId: 'b', what: 'water' },
  { tick: 21, type: 'heard_wrong', fromId: 'b', what: 'water' },
]

function humanView(overrides: Partial<HumanView> = {}): HumanView {
  const personality = Object.fromEntries(Object.keys(TRAIT_LABELS).map((trait, i) => [trait, (i + 1) / 10]))
  return {
    id: 'a',
    identity: { name: 'Ann', archetype: 'explorer' },
    life: { sex: 'female', bornTick: 0, lifespan: 100000, hp: 55.2, generation: 2, motherId: 'b', fatherId: 'zz', lastAttackedTick: 1000 },
    activity: { kind: 'gather', path: [{ x: 1, y: 1 }], reason: 'priority' },
    inventory: { food: 2, wood: 3 },
    needs: { hunger: 80.7, thirst: 20.2, energy: 55, social: 99.9 },
    status: { critical: ['thirst'] },
    personality,
    knowledge: { explored: 0.456, water: true, shelters: 2, food: 5 },
    heard: [{ key: 'h1', kind: 'water', fromId: 'b', fromName: 'Bob', heardTick: 90, confidence: 0.755 }],
    relationships: [
      { humanId: 'b', name: 'Bob', affinity: 12.4, familiarity: 30.6, lastInteractionTick: 100, lastSeenTick: 200 },
      { humanId: 'c', name: 'Cay', affinity: -5.5, familiarity: 1, lastInteractionTick: null, lastSeenTick: 0 },
    ],
    experiences: EXPERIENCES,
    ...overrides,
  } as unknown as HumanView
}

function inspector(tab: TabId, extra: Record<string, unknown> = {}): string {
  const human = humanView()
  return renderToStaticMarkup(
    createElement(HumanInspector, {
      humans: [human, humanView({ id: 'b', identity: { name: 'Bob', archetype: 'hunter' } as HumanView['identity'], life: undefined })],
      records: {},
      names: NAMES,
      hpMax: 100,
      alarmTicks: 2000,
      selectedId: 'a',
      tick: 1500,
      onSelect: noop,
      following: true,
      onFollow: noop,
      tab,
      onTab: noop,
      ...extra,
    }),
  )
}

const TABS: TabId[] = ['needs', 'knowledge', 'personality', 'relationships', 'experiences']

describe('Human Inspector with trait drift (D-091)', () => {
  const innate = baseTraits('explorer')
  const drifted = (personality: Traits) =>
    inspector('personality', { humans: [humanView({ identity: { name: 'Ann', archetype: 'explorer' } as HumanView['identity'], innate, personality })] })

  it('shows the change since birth and what the human now acts like', () => {
    const html = drifted(baseTraits('hunter'))
    expect(html).toContain(ARCHETYPE_LABELS.hunter)
    expect(html).toMatch(/\d+% \([+-]\d+\)/)
  })

  it('shows neither before any change', () => {
    const html = drifted({ ...innate })
    expect(html).not.toContain('ตอนนี้ทำตัวคล้าย')
    expect(html).not.toMatch(/% \(/)
  })
})

describe('UI markup (T-046 R1b characterization)', () => {
  it.each(TABS)('renders the Human Inspector %s tab', (tab) => {
    expect(inspector(tab)).toMatchSnapshot()
  })

  it('renders the Human Inspector for a human that was never bitten, with no heard facts and no relations', () => {
    const bare = humanView({ life: undefined, heard: [], relationships: [], experiences: [], activity: { kind: 'explore', path: [{ x: 0, y: 0 }] } as HumanView['activity'] })
    for (const tab of TABS) {
      expect(inspector(tab, { humans: [bare], alarmTicks: undefined })).toMatchSnapshot()
    }
  })

  it('renders a departed human and an empty selection', () => {
    const record: LifeRecord = { id: 'd', name: 'Dee', colour: 1, archetype: 'settler', sex: 'male', generation: 1, bornTick: 0, diedTick: 2880, cause: 'wolf', motherId: 'b', fatherId: 'c' }
    const open: LifeRecord = { ...record, diedTick: null, cause: null }
    expect(inspector('needs', { humans: [], selectedId: 'd', records: { d: record } })).toMatchSnapshot()
    expect(inspector('needs', { humans: [], selectedId: 'd', records: { d: { ...record, cause: null, motherId: undefined } } })).toMatchSnapshot()
    expect(inspector('needs', { humans: [], selectedId: 'd', records: { d: open } })).toMatchSnapshot()
    expect(inspector('needs', { humans: [], selectedId: null })).toMatchSnapshot()
  })

  it('renders every event type in the Event Log', () => {
    const at = { tick: 61 }
    const events = [
      { ...at, actors: ['a'], type: 'human.need_critical', data: { need: 'thirst' } },
      { ...at, actors: ['a'], type: 'human.discovered', data: { what: 'food' } },
      { ...at, actors: ['a'], type: 'human.ate', data: { hunger: 70.6 } },
      { ...at, actors: ['a'], type: 'human.drank', data: { thirst: 80.4 } },
      { ...at, actors: ['a'], type: 'human.rested', data: { sheltered: true } },
      { ...at, actors: ['a'], type: 'human.rested', data: { sheltered: false } },
      { ...at, actors: ['a'], type: 'human.found_empty', data: { placeId: 'tree-3' } },
      { ...at, actors: ['a'], type: 'human.found_empty', data: { placeId: 'bush-3' } },
      { ...at, actors: ['a', 'b'], type: 'human.met', data: {} },
      { ...at, actors: ['a', 'b'], type: 'human.invited', data: {} },
      { ...at, actors: ['a', 'b'], type: 'human.declined', data: {} },
      { ...at, actors: ['a', 'b'], type: 'human.conversation_started', data: {} },
      { ...at, actors: ['a', 'b'], type: 'human.shared_knowledge', data: { what: 'shelter' } },
      { ...at, actors: ['a', 'b'], type: 'human.confirmed_knowledge', data: { what: 'water' } },
      { ...at, actors: ['a', 'b'], type: 'human.conversed', data: { ticks: 9, completed: true, affinityChange: [1, 1] } },
      { ...at, actors: ['a', 'b'], type: 'human.conversed', data: { ticks: 4, completed: false, affinityChange: [1, 1] } },
      { ...at, actors: ['a', 'b'], type: 'human.shared_food', data: {} },
      { ...at, actors: ['a', 'b'], type: 'human.shelter_granted', data: { shelterId: 's' } },
      { ...at, actors: ['a', 'b'], type: 'human.shelter_refused', data: { shelterId: 's' } },
      { ...at, actors: ['a'], type: 'human.shelter_turned_away', data: { shelterId: 's' } },
      { ...at, actors: ['a'], type: 'human.hunted', data: { animalId: 'd1' } },
      { ...at, actors: ['a'], type: 'human.attacked', data: { wolfId: 'w', hp: 33.4 } },
      { ...at, actors: ['a'], type: 'human.attacked', data: { wolfId: 'w', hp: -4 } },
      { ...at, actors: ['a', 'b', 'c'], type: 'human.born', data: {} },
      { ...at, actors: ['a'], type: 'human.died', data: { cause: 'hunger', ageDays: 12 } },
      { ...at, actors: [], type: 'world.extinct', data: {} },
      { ...at, actors: ['a'], type: 'structure.built', data: { structureId: 's', pos: { x: 1, y: 2 } } },
      { ...at, actors: [], type: 'creator.food_placed', data: { resourceId: 'r', pos: { x: 3, y: 4 }, amount: 5 } },
      { ...at, actors: [], type: 'creator.food_set', data: { resourceId: 'r', from: 1, to: 9 } },
      { ...at, actors: ['a'], type: 'creator.human_moved', data: { from: { x: 0, y: 0 }, to: { x: 5, y: 6 } } },
      { ...at, actors: ['a'], type: 'creator.need_set', data: { need: 'energy', from: 1, to: 90 } },
      { ...at, actors: ['zz'], type: 'creator.human_added', data: { pos: { x: 7, y: 8 } } },
      { ...at, actors: ['a'], type: 'creator.human_removed', data: {} },
      { ...at, actors: ['a'], type: 'creator.trait_set', data: { trait: 'courage', from: 0.1, to: 0.9 } },
    ].map((event, id) => ({ ...event, id }) as unknown as LoggedEvent)
    expect(renderToStaticMarkup(createElement(EventLog, { events, names: NAMES, active: new Set(EVENT_GROUPS), onToggle: noop }))).toMatchSnapshot()
    expect(renderToStaticMarkup(createElement(EventLog, { events: [], names: NAMES, active: new Set(EVENT_GROUPS), onToggle: noop }))).toMatchSnapshot()
  })

  it('renders World Status with and without a population, wolves and shelters', () => {
    const base: WorldSummary = { population: 3, bushes: 10, foodUnits: 40, foodCapacity: 100, emptyBushes: 2, everLived: 0, deaths: {}, highestGeneration: 0, extinct: false, shelters: [] }
    const rich: WorldSummary = {
      ...base,
      everLived: 7,
      highestGeneration: 3,
      deaths: { hunger: 2, wolf: 1 },
      wolves: 4,
      shelters: [
        { id: 'shelter-7', builderId: null, inside: 1, capacity: 4 },
        { id: 'shelter-12', builderId: 'a', inside: 0, capacity: 2 },
      ],
    } as WorldSummary
    expect(renderToStaticMarkup(createElement(WorldStatus, { tick: 2000, status: base, names: {}, onFocusShelter: () => {} }))).toMatchSnapshot()
    expect(renderToStaticMarkup(createElement(WorldStatus, { tick: 2000, status: rich, names: { a: 'A' }, onFocusShelter: () => {} }))).toMatchSnapshot()
  })

  it('renders the Creator panel for each tool, with a selected human and a bush', () => {
    const props = {
      tool: 'select' as const,
      onTool: noop,
      newcomer: { sex: 'female' as const, archetype: 'hunter' as const },
      onNewcomer: noop,
      population: true,
      problem: null,
      human: humanView(),
      bush: { id: 'bush-1', amount: 3, capacity: 8 },
      onIssue: () => null,
    }
    for (const tool of ['select', 'place_food', 'move_human', 'add_human'] as const) {
      expect(renderToStaticMarkup(createElement(CreatorPanel, { ...props, tool }))).toMatchSnapshot()
    }
    expect(renderToStaticMarkup(createElement(CreatorPanel, { ...props, population: false, human: undefined, bush: null, problem: 'not_grass' }))).toMatchSnapshot()
  })
})
