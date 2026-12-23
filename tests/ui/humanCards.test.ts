import { createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HumanView } from '../../src/app/store'
import { CardRow } from '../../src/ui/CardRow'
import { CardsToggle } from '../../src/ui/CardsToggle'
import { HumanCards } from '../../src/ui/HumanCards'
import { heldOrder, humanCards } from '../../src/ui/cardList'
import { en } from '../../src/ui/i18n/en'
import { th } from '../../src/ui/i18n/th'

const noop = () => undefined

function human(id: string, { needs = {}, critical = [] as string[], kind = 'idle' } = {}): HumanView {
  return {
    id,
    identity: { name: `N-${id}`, archetype: 'explorer' },
    needs: { hunger: 50, thirst: 50, energy: 50, social: 50, ...needs },
    status: { critical },
    activity: { kind, path: [] },
  } as unknown as HumanView
}

const cards = (humans: HumanView[]) => humanCards({ humans, tick: 0, hpMax: 100 })
const crowd = (count: number) => Array.from({ length: count }, (_, i) => human(`human-${i + 1}`, { kind: 'build' }))

describe('humanCards (D-106)', () => {
  it('puts the watched first in watch order, then the rest by id', () => {
    const humans = [
      human('human-10'),
      human('human-2'),
      human('human-7', { kind: 'build' }),
      human('human-9', { needs: { thirst: 1 }, critical: ['thirst'] }),
    ]
    expect(cards(humans).map((card) => [card.id, card.reason])).toEqual([
      ['human-9', 'thirst'],
      ['human-7', 'building'],
      ['human-2', null],
      ['human-10', null],
    ])
  })

  it('highlights at most three of 50 and keeps every human', () => {
    const all = cards(crowd(50))
    expect(all).toHaveLength(50)
    expect(all.filter((card) => card.reason !== null)).toHaveLength(3)
  })

  it('shows the lowest need, social included, rounded down', () => {
    const [card] = cards([human('a', { needs: { social: 3.9 }, critical: ['social'] })])
    expect(card?.need).toEqual({ kind: 'social', value: 3, critical: true })
  })
})

describe('heldOrder', () => {
  it('follows the latest order while free', () => {
    expect(heldOrder(['a', 'b'], ['b', 'a'], false)).toEqual(['b', 'a'])
  })

  it('keeps places while held, drops the gone and appends the new', () => {
    expect(heldOrder(['a', 'b', 'c'], ['d', 'c', 'a'], true)).toEqual(['a', 'c', 'd'])
  })
})

/** The click handlers of a tree, one per human card, in order. */
function clicks(node: ReactNode): (() => void)[] {
  if (Array.isArray(node)) return node.flatMap(clicks)
  if (!isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return []
  return node.props.onClick ? [node.props.onClick] : clicks(node.props.children)
}

describe('HumanCards', () => {
  const props = { tick: 0, hpMax: 100, selectedId: 'b', onSelect: noop, onFollow: noop }

  it('renders nothing when nobody is alive', () => {
    expect(renderToStaticMarkup(createElement(HumanCards, { ...props, humans: [] }))).toBe('')
  })

  it('shows one button per human, pressed for the selected one, with reason or activity', () => {
    const humans = [human('a', { kind: 'eat' }), human('b', { needs: { hunger: 4 }, critical: ['hunger'] })]
    const markup = renderToStaticMarkup(createElement(HumanCards, { ...props, humans }))
    expect(markup.match(/<button[^>]*data-human-id/g)).toHaveLength(2)
    expect(markup).toContain(`<section aria-label="${th.cards.region}"`)
    expect(markup).toMatch(/data-human-id="b" aria-pressed="true"/)
    expect(markup).toMatch(/data-human-id="a" aria-pressed="false"/)
    expect(markup).toContain(th.watch.reason.hunger)
    expect(markup).toContain(th.activity.eat)
    expect(markup).toContain(th.inspector.critical)
  })

  it('selects the human, then turns follow on', () => {
    const calls: unknown[] = []
    let tree: ReactNode = null
    // Rendered through a probe: the component uses hooks, so it cannot be called bare.
    const Probe = () => {
      tree = CardRow({
        cards: cards([human('a')]),
        selectedId: null,
        onSelect: (id) => calls.push(['select', id]),
        onFollow: (following) => calls.push(['follow', following]),
      })
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    clicks(tree)[0]?.()
    expect(calls).toEqual([['select', 'a'], ['follow', true]])
  })
})

describe('card toggle', () => {
  it('shows the cards at first, with a hide button that has no pressed state', () => {
    const markup = renderToStaticMarkup(createElement(HumanCards, { tick: 0, hpMax: 100, selectedId: null, onSelect: noop, onFollow: noop, humans: [human('a')] }))
    const toggle = /<button[^>]*>/.exec(markup)?.[0] ?? ''
    expect(toggle).toContain(`aria-label="${th.cards.hide}"`)
    expect(toggle).not.toContain('aria-pressed')
    expect(markup).toContain('<ul')
  })

  it.each([
    [true, th.cards.hide],
    [false, th.cards.show],
  ])('names the action when shown is %s', (shown, label) => {
    const markup = renderToStaticMarkup(createElement(CardsToggle, { shown, onToggle: noop }))
    expect(markup).toContain(`aria-label="${label}"`)
    expect(markup).toContain(`<span>${label}</span>`)
  })

  it('uses the approved wording in both languages', () => {
    expect(th.cards).toEqual({ region: 'การ์ดตัวละคร', hide: 'ซ่อนการ์ด', show: 'แสดงการ์ด' })
    expect(en.cards).toEqual({ region: 'Character cards', hide: 'Hide cards', show: 'Show cards' })
  })
})
