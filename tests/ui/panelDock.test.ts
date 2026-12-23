import { Activity, User } from 'lucide-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { dockItems, useDockPanel } from '../../src/app/dockItems'
import type { SimulationStore, Snapshot } from '../../src/app/store'
import { th } from '../../src/ui/i18n/th'
import { PanelDock, toggledPanel } from '../../src/ui/PanelDock'

const ITEMS = [
  { id: 'a', title: 'first', icon: User, content: 'first content' },
  { id: 'b', title: 'second', icon: Activity, content: 'second content' },
]

const render = (openId: string | null) => renderToStaticMarkup(createElement(PanelDock, { items: ITEMS, openId, onOpen: () => undefined }))

describe('PanelDock (D-102)', () => {
  it('shows a labelled button per panel and no panel while all are closed', () => {
    const markup = render(null)
    expect(markup.match(/aria-expanded="false"/g)).toHaveLength(2)
    expect(markup).toContain('<span>first</span>')
    expect(markup).not.toContain('<section')
    expect(markup).not.toContain('aria-controls')
  })

  it('shows only the open panel and ties its button to it', () => {
    const markup = render('b')
    const id = /<section id="([^"]+)"/.exec(markup)?.[1]
    expect(markup.match(/aria-expanded="true"/g)).toHaveLength(1)
    expect(markup.match(/<section/g)).toHaveLength(1)
    expect(markup).toContain(`aria-expanded="true" aria-controls="${id}"`)
    expect(markup).toContain('second content')
    expect(markup).not.toContain('first content')
  })

  it('closes the open panel by its own button and switches by another', () => {
    expect(toggledPanel(null, 'a')).toBe('a')
    expect(toggledPanel('a', 'a')).toBeNull()
    expect(toggledPanel('a', 'b')).toBe('b')
  })

  it('lists inspector, world status, event log, then Creator', () => {
    const snapshot = { humans: [], records: {} } as unknown as Snapshot
    const log = { active: new Set<never>(), onToggle: () => undefined }
    const items = dockItems({} as SimulationStore, snapshot, 'needs', () => undefined, log, th)
    expect(items.map((item) => item.id)).toEqual(['inspector', 'status', 'log', 'creator'])
  })

  it.each([
    ['creator', 0],
    ['status', 1],
    [null, 1],
  ])('opening %s returns to the select tool %i times (D-078)', (id, calls) => {
    const setTool = vi.fn()
    /** Opens the panel during its first render. */
    function Harness() {
      const { openPanel, openDockPanel } = useDockPanel({ setTool } as unknown as SimulationStore)
      // A closed dock is the start state, so null needs one call of its own.
      if (openPanel === null && setTool.mock.calls.length === 0) openDockPanel(id)
      return null
    }
    renderToStaticMarkup(createElement(Harness))
    expect(setTool).toHaveBeenCalledTimes(calls)
    if (calls) expect(setTool).toHaveBeenCalledWith('select')
  })
})
