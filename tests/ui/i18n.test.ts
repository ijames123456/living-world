import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { WorldSummary } from '../../src/simulation/worldStatus'
import { CreatorPanel } from '../../src/ui/CreatorPanel'
import { LocaleContext } from '../../src/ui/i18n'
import { en } from '../../src/ui/i18n/en'
import { th } from '../../src/ui/i18n/th'
import { WorldStatus } from '../../src/ui/WorldStatus'

const noop = () => undefined

function inEnglish(element: ReactElement): string {
  return renderToStaticMarkup(createElement(LocaleContext.Provider, { value: 'en' }, element))
}

describe('i18n (T-053)', () => {
  it('has the same entries in both languages, with no Thai in English', () => {
    for (const key of Object.keys(th) as (keyof typeof th)[]) {
      expect(Object.keys(en[key])).toEqual(Object.keys(th[key]))
    }
    expect(JSON.stringify(en)).not.toMatch(/[\u0E00-\u0E7F]/)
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
})
