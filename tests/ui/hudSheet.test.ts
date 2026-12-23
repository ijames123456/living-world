import { User } from 'lucide-react'
import { createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { dockItems, useDockPanel } from '../../src/app/dockItems'
import type { SimulationStore, Snapshot } from '../../src/app/store'
import { BottomBar } from '../../src/ui/BottomBar'
import { DockPanel } from '../../src/ui/DockPanel'
import { en } from '../../src/ui/i18n/en'
import { th } from '../../src/ui/i18n/th'
import { PanelDock, type DockItem } from '../../src/ui/PanelDock'
import { cardsShown } from '../../src/ui/useShortScreen'

// HUD redesign PR 4 (T-064): close button, phone bottom sheet, speed dropdown, short screens.

const noop = () => undefined
const ITEM: DockItem = { id: 'a', title: 'first', icon: User, content: 'body' }

const panel = (item: DockItem, tall = false) =>
  renderToStaticMarkup(createElement(DockPanel, { id: 'p', item, positions: { current: new Map() }, tall, onTall: noop, onClose: noop }))

/** The close handler the dock gives its open panel. */
function closeHandler(tree: ReactNode): (() => void) | undefined {
  if (Array.isArray(tree)) return tree.map(closeHandler).find(Boolean)
  if (!isValidElement<{ children?: ReactNode; onClose?: () => void }>(tree)) return undefined
  return tree.props.onClose ?? closeHandler(tree.props.children)
}

describe('panel header', () => {
  it('has a named close button and a phone-only expand button', () => {
    const markup = panel(ITEM)
    expect(markup).toContain(`aria-label="${th.app.closePanel}"`)
    expect(markup).toMatch(new RegExp(`md:hidden">${th.app.expandPanel}</button>`))
    expect(markup).toContain('max-md:max-h-[min(100%,50dvh)]')
  })

  it('reads shrink and fills the space while tall', () => {
    const markup = panel(ITEM, true)
    expect(markup).toContain(`>${th.app.shrinkPanel}</button>`)
    expect(markup).toContain('max-md:h-full')
  })

  it('has no expand button for a panel that stays low, and is wide only with two columns', () => {
    expect(panel({ ...ITEM, keepLow: true })).not.toContain(th.app.expandPanel)
    expect(panel(ITEM)).not.toContain('wide:w-165')
    expect(panel({ ...ITEM, twoColumn: true })).toContain('wide:w-165')
  })

  it('closes through the same handler the dock buttons use, so the tool is disarmed (D-078)', () => {
    const onOpen = vi.fn()
    let tree: ReactNode = null
    // Rendered through a probe: the component uses hooks, so it cannot be called bare.
    const Probe = () => {
      tree = PanelDock({ items: [ITEM], openId: 'a', onOpen })
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    closeHandler(tree)?.()
    expect(onOpen).toHaveBeenCalledWith(null)
  })

  it('has the approved wording in both languages', () => {
    expect([th.app.closePanel, th.app.expandPanel, th.app.shrinkPanel]).toEqual(['ปิดแผง', 'ขยาย', 'ย่อ'])
    expect([en.app.closePanel, en.app.expandPanel, en.app.shrinkPanel]).toEqual(['Close panel', 'Expand', 'Shrink'])
  })
})

describe('dock items', () => {
  const log = { active: new Set<never>(), onToggle: noop }
  const items = (tool: string) => dockItems({} as SimulationStore, { humans: [], records: {}, tool } as unknown as Snapshot, 'needs', noop, log, th)

  it('gives only the inspector two columns', () => {
    expect(items('select').filter((item) => item.twoColumn).map((item) => item.id)).toEqual(['inspector'])
  })

  it('keeps the Creator panel low only while a tool is armed (D-089)', () => {
    expect(items('select').at(-1)?.keepLow).toBe(false)
    expect(items('move_human').at(-1)?.keepLow).toBe(true)
  })
})

describe('closing a panel', () => {
  it('goes back to the select tool', () => {
    const setTool = vi.fn()
    let dock: ReturnType<typeof useDockPanel> | undefined
    const Probe = () => {
      dock = useDockPanel({ setTool } as unknown as SimulationStore)
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    dock?.openDockPanel(null)
    expect(setTool).toHaveBeenCalledWith('select')
  })
})

describe('speed dropdown', () => {
  it('is a labelled select on phones, with the buttons from 768px up', () => {
    const markup = renderToStaticMarkup(
      createElement(BottomBar, { paused: false, speed: 4, zoom: 1, onPause: noop, onSpeed: noop, onZoomIn: noop, onZoomOut: noop }),
    )
    expect(markup).toContain(`<select aria-label="${th.controls.speed}"`)
    expect(markup).toContain('<option value="4" selected="">4×</option>')
    expect(markup).toMatch(/<fieldset[^>]*max-md:hidden/)
  })
})

describe('card default', () => {
  it.each([
    [null, false, true],
    [null, true, false],
    [true, true, true],
    [false, false, false],
  ])('choice %s on a short screen %s shows %s', (choice, short, shown) => {
    expect(cardsShown(choice, short)).toBe(shown)
  })
})
