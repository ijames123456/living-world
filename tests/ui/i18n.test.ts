import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { NewGameDialog } from '../../src/app/NewGameDialog'
import type { HumanView, LoggedEvent } from '../../src/app/store'
import type { Experience } from '../../src/simulation/engine/types'
import type { WorldSummary } from '../../src/simulation/worldStatus'
import { BottomBar } from '../../src/ui/BottomBar'
import { CreatorPanel } from '../../src/ui/CreatorPanel'
import { EventLog } from '../../src/ui/EventLog'
import { EVENT_GROUPS } from '../../src/ui/eventGroups'
import { GameMenu } from '../../src/ui/GameMenu'
import { HumanCards } from '../../src/ui/HumanCards'
import { HumanInspector } from '../../src/ui/HumanInspector'
import { LocaleContext } from '../../src/ui/i18n'
import { en } from '../../src/ui/i18n/en'
import enSource from '../../src/ui/i18n/en.ts?raw'
import { th } from '../../src/ui/i18n/th'
import { TAB_IDS } from '../../src/ui/inspectorTabs'
import { PanelDock } from '../../src/ui/PanelDock'
import { TopBar } from '../../src/ui/TopBar'
import { WorldStatus } from '../../src/ui/WorldStatus'

const noop = () => undefined
const THAI = /[\u0E00-\u0E7F]/

/** Every entry name of a message table, nested ones included. */
function paths(table: object, prefix = ''): string[] {
  return Object.entries(table).flatMap(([key, value]) => (typeof value === 'object' ? paths(value, `${prefix}${key}.`) : [prefix + key]))
}

const HUMAN = {
  id: 'a',
  identity: { name: 'Ann', archetype: 'explorer' },
  life: { sex: 'female', bornTick: 0, hp: 90, generation: 2, motherId: 'b', fatherId: 'c', lastAttackedTick: 1000 },
  activity: { kind: 'gather', path: [{ x: 1, y: 1 }], reason: 'priority' },
  inventory: { food: 2, wood: 3 },
  needs: { hunger: 80, thirst: 80, energy: 80, social: 80 },
  status: { critical: [] },
  personality: { curiosity: 1, sociability: 1, diligence: 1, caution: 1, courage: 1, generosity: 1, patience: 1 },
  knowledge: { explored: 0.5, water: true, shelters: 2, food: 5 },
  heard: [{ key: 'h1', kind: 'water', fromId: 'b', fromName: 'Bob', heardTick: 90, confidence: 0.7 }],
  relationships: [{ humanId: 'b', name: 'Bob', affinity: 12, familiarity: 30, lastInteractionTick: null, lastSeenTick: 200 }],
  experiences: [{ tick: 1, type: 'discovered', what: 'water' }, { tick: 2, type: 'conversed', withId: 'b', affinityChange: 4 }] satisfies Experience[],
} as unknown as HumanView

function inEnglish(element: ReactElement): string {
  return renderToStaticMarkup(createElement(LocaleContext.Provider, { value: 'en' }, element))
}

describe('i18n (T-053)', () => {
  it('has the same entries in both languages, with no Thai in English', () => {
    expect(paths(en).sort()).toEqual(paths(th).sort())
    // The source, not the object: sentence functions hide their text from the object.
    expect(enSource).not.toMatch(THAI)
  })

  it('shows a Creator refusal in the language of the context', () => {
    const props = { tool: 'select' as const, onTool: noop, newcomer: { sex: 'female' as const, archetype: 'hunter' as const }, onNewcomer: noop, population: false, problem: 'not_grass' as const, human: undefined, bush: null, onIssue: () => null }
    expect(inEnglish(createElement(CreatorPanel, props))).toContain(en.problem.not_grass)
  })

  it('shows death causes in the language of the context', () => {
    const status = { population: 1, bushes: 0, foodUnits: 0, foodCapacity: 1, emptyBushes: 0, everLived: 2, deaths: { wolf: 1 }, highestGeneration: 0, extinct: false, shelters: [] } as unknown as WorldSummary
    const markup = inEnglish(createElement(WorldStatus, { tick: 1, status, names: {}, onFocusShelter: noop }))
    expect(markup).toContain(`: ${en.cause.wolf}<`)
  })
  it('shows the Human Inspector in English on every tab', () => {
    for (const tab of TAB_IDS) {
      const props = { humans: [HUMAN], records: {}, names: { b: 'Bob', c: 'Cay' }, hpMax: 100, selectedId: 'a', tick: 1500, onSelect: noop, following: false, onFollow: noop, tab, onTab: noop }
      expect(inEnglish(createElement(HumanInspector, props))).not.toMatch(THAI)
    }
  })

  it('writes Event Log sentences in English', () => {
    const events = [
      { id: 1, tick: 61, actors: ['a'], type: 'human.died', data: { cause: 'wolf', ageDays: 1 } },
      { id: 2, tick: 61, actors: ['a', 'b'], type: 'human.shared_knowledge', data: { what: 'food' } },
    ] as unknown as LoggedEvent[]
    const markup = inEnglish(createElement(EventLog, { events, names: { a: 'Ann', b: 'Bob' }, active: new Set(EVENT_GROUPS), onToggle: noop }))
    expect(markup).toContain('Ann was killed by a wolf, age 1 day')
    expect(markup).toContain('Ann told Bob about a food bush')
    expect(markup).toContain('Day 1 01:01')
    expect(markup).not.toMatch(THAI)
  })

  it('writes the group sentences in English', () => {
    const name = (id: string | undefined) => ({ a: 'Ann', b: 'Bob' })[id!]!
    const at = { tick: 1 }
    const groupId = 'a:1'
    expect(en.event['human.founded_group']({ ...at, type: 'human.founded_group', actors: ['a', 'b'], data: { groupId } }, name)).toBe('Ann and Bob founded a group')
    expect(en.event['human.joined_group']({ ...at, type: 'human.joined_group', actors: ['a', 'b'], data: { groupId } }, name)).toBe('Ann joined the group of Bob')
    expect(en.event['human.split_group']({ ...at, type: 'human.split_group', actors: ['a', 'b'], data: { groupId, fromGroupId: 'x:1' } }, name)).toBe('Ann and Bob broke away to start a new group')
    const left = (reason: 'lost' | 'cold' | 'moved') => en.event['human.left_group']({ ...at, type: 'human.left_group', actors: ['a'], data: { groupId, reason } }, name)
    expect([left('lost'), left('cold'), left('moved')]).toEqual([
      'Ann left the group after losing touch with everyone in it',
      'Ann left a group that no longer felt like home',
      'Ann left the old group for another one',
    ])
  })

  it('shows the bars, menu, New Game, Creator, human cards and World Status in English', () => {
    const newcomer = { sex: 'female' as const, archetype: 'hunter' as const }
    const status = { population: 1, bushes: 1, foodUnits: 0, foodCapacity: 1, emptyBushes: 0, everLived: 2, deaths: { wolf: 1 }, highestGeneration: 0, extinct: false, wolves: 1, shelters: [{ id: 'shelter-1', builderId: 'a', inside: 0, capacity: 2 }] } as unknown as WorldSummary
    const screens = [
      createElement(GameMenu, { seed: 1, saveLabel: 'x', loadLabel: 'x', onClose: noop, onSave: noop, onExport: noop, onFile: noop, onNewGame: noop }),
      createElement(TopBar, { tick: 1, speed: 1, effectiveSpeed: 0.4, population: 6, autosave: false, menuOpen: false, menuButton: { current: null }, onOpenMenu: noop }),
      createElement(BottomBar, { paused: true, speed: 1, zoom: 1, onPause: noop, onSpeed: noop, onZoomIn: noop, onZoomOut: noop }),
      createElement(PanelDock, { items: [], openId: null, onOpen: noop }),
      createElement(NewGameDialog, { replacesWorld: true, onCancel: noop, onStart: noop }),
      createElement(CreatorPanel, { tool: 'add_human', onTool: noop, newcomer, onNewcomer: noop, population: true, problem: null, human: HUMAN, bush: { id: 'bush-1', amount: 1, capacity: 2 }, onIssue: () => null }),
      createElement(HumanCards, { humans: [HUMAN, { ...HUMAN, id: 'b', life: { ...HUMAN.life!, hp: 1 }, status: { critical: ['hunger'], speedMultiplier: 1 } }], tick: 1500, hpMax: 100, selectedId: 'a', onSelect: noop, onFollow: noop }),
      createElement(WorldStatus, { tick: 1, status, names: { a: 'Ann' }, onFocusShelter: noop }),
    ]
    for (const screen of screens) {
      // The Thai button of the language switch keeps its own name in every language.
      const markup = inEnglish(screen).replace('>ไทย</button>', '></button>')
      expect(markup).not.toBe('')
      expect(markup).not.toMatch(THAI)
    }
  })
})
