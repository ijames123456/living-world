import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HumanView } from '../../src/app/store'
import { watchList } from '../../src/ui/watchList'
import { WatchSection } from '../../src/ui/WatchSection'

const TICK = 1000
const ALARM = 100
const BITTEN = 'bitten'
const HURT = 'hurt'
const BUILDING = 'building'

interface Options {
  hp?: number
  bittenAt?: number
  noLife?: boolean
  needs?: Partial<HumanView['needs']>
  critical?: HumanView['status']['critical']
  kind?: string
}

function human(id: string, { hp = 100, bittenAt, noLife, needs, critical = [], kind = 'idle' }: Options = {}): HumanView {
  return {
    id,
    identity: { name: `N-${id}`, archetype: 'explorer' },
    life: noLife ? undefined : { hp, lastAttackedTick: bittenAt },
    needs: { hunger: 50, thirst: 50, energy: 50, social: 50, ...needs },
    status: { critical },
    activity: { kind, path: [] },
  } as unknown as HumanView
}

function list(humans: HumanView[], alarmTicks: number | undefined = ALARM) {
  return watchList({ humans, tick: TICK, alarmTicks, hpMax: 100 })
}

const reasons = (humans: HumanView[]) => list(humans).map((entry) => entry.reason)
const ids = (humans: HumanView[]) => list(humans).map((entry) => entry.id)

describe('watchList', () => {
  it('lists a human bitten while the alarm runs, not after it', () => {
    expect(list([human('a', { bittenAt: TICK - ALARM + 1 })])).toEqual([{ id: 'a', name: 'N-a', reason: BITTEN }])
    expect(list([human('a', { bittenAt: TICK - ALARM })])).toEqual([])
    expect(watchList({ humans: [human('a', { bittenAt: TICK })], tick: TICK, hpMax: 100 })).toEqual([])
  })

  it('lists a human below 40% HP, relative to the maximum', () => {
    expect(reasons([human('a', { hp: 39.9 })])).toEqual([HURT])
    expect(list([human('a', { hp: 40 })])).toEqual([])
    expect(watchList({ humans: [human('a', { hp: 70 })], tick: TICK, hpMax: 200 })).toHaveLength(1)
  })

  it.each([
    'hunger',
    'thirst',
    'energy',
  ] as const)('names a critical %s', (need) => {
    expect(reasons([human('a', { critical: [need] })])).toEqual([need])
  })

  it('names the lowest critical survival need', () => {
    const needs = { hunger: 15, thirst: 5, energy: 10, social: 0 }
    expect(reasons([human('a', { needs, critical: ['social', 'hunger', 'thirst', 'energy'] })])).toEqual(['thirst'])
  })

  it('ignores a critical social need', () => {
    expect(list([human('a', { needs: { social: 0 }, critical: ['social'] })])).toEqual([])
  })

  it('lists a human who is building', () => {
    expect(reasons([human('a', { kind: 'build' })])).toEqual([BUILDING])
  })

  it('skips bite and HP for a human without a life, but keeps needs and building', () => {
    expect(list([human('a', { noLife: true })])).toEqual([])
    expect(reasons([human('a', { noLife: true, kind: 'build' })])).toEqual([BUILDING])
  })

  it('gives each human only its highest criterion', () => {
    const all: Options = { bittenAt: TICK, hp: 10, critical: ['thirst'], kind: 'build' }
    expect(reasons([human('a', all)])).toEqual([BITTEN])
    expect(reasons([human('a', { ...all, bittenAt: undefined })])).toEqual([HURT])
    expect(reasons([human('a', { ...all, bittenAt: undefined, hp: 90 })])).toEqual(['thirst'])
  })

  it('orders by criterion before severity', () => {
    const humans = [
      human('d', { kind: 'build' }),
      human('c', { needs: { thirst: 0 }, critical: ['thirst'] }),
      human('b', { hp: 1 }),
      human('a', { bittenAt: TICK - 50 }),
    ]
    expect(ids(humans)).toEqual(['a', 'b', 'c'])
    expect(ids(humans.slice(0, 2))).toEqual(['c', 'd'])
  })

  it('puts the most recent bite first', () => {
    expect(ids([human('a', { bittenAt: TICK - 9 }), human('b', { bittenAt: TICK - 1 })])).toEqual(['b', 'a'])
  })

  it('puts the lowest HP first', () => {
    expect(ids([human('a', { hp: 30 }), human('b', { hp: 5 })])).toEqual(['b', 'a'])
  })

  it('puts the lowest need first', () => {
    const humans = [
      human('a', { needs: { hunger: 12 }, critical: ['hunger'] }),
      human('b', { needs: { energy: 3 }, critical: ['energy'] }),
    ]
    expect(ids(humans)).toEqual(['b', 'a'])
  })

  it('breaks ties by id, human-2 before human-10, whatever the input order', () => {
    const humans = [human('human-10', { kind: 'build' }), human('human-2', { kind: 'build' })]
    expect(ids(humans)).toEqual(['human-2', 'human-10'])
    expect(ids([...humans].reverse())).toEqual(['human-2', 'human-10'])
  })

  it('keeps at most three', () => {
    expect(ids(['a', 'b', 'c', 'd'].map((id) => human(id, { kind: 'build' })))).toEqual(['a', 'b', 'c'])
  })

  it('is empty when nobody qualifies', () => {
    expect(list([])).toEqual([])
    expect(list([human('a'), human('b')])).toEqual([])
  })
})

/** Every button element in a tree of host elements. */
function buttons(node: ReactNode): ReactElement<{ onClick: () => void }>[] {
  if (Array.isArray(node)) return node.flatMap(buttons)
  if (!isValidElement<{ children?: ReactNode; onClick: () => void }>(node)) return []
  return node.type === 'button' ? [node] : buttons(node.props.children)
}

describe('WatchSection', () => {
  const noop = () => undefined

  it('renders nothing without entries', () => {
    expect(renderToStaticMarkup(createElement(WatchSection, { entries: [], onSelect: noop, onFollow: noop }))).toBe('')
  })

  it('selects the human, then turns follow on', () => {
    const calls: unknown[] = []
    let tree: ReactNode = null
    // Rendered through a probe: the component reads the language context, so it cannot be called bare.
    const Probe = () => {
      tree = WatchSection({
        entries: [{ id: 'a', name: 'Ann', reason: HURT }],
        onSelect: (id) => calls.push(['select', id]),
        onFollow: (following) => calls.push(['follow', following]),
      })
      return null
    }
    renderToStaticMarkup(createElement(Probe))
    buttons(tree)[0]?.props.onClick()
    expect(calls).toEqual([['select', 'a'], ['follow', true]])
  })
})
