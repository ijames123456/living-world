import { User } from 'lucide-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SPEEDS, type TileProblem } from '../../src/app/store'
import { NewGameDialog } from '../../src/app/NewGameDialog'
import { MAX_SEED } from '../../src/app/newGameOptions'
import { BottomBar } from '../../src/ui/BottomBar'
import { CreatorPanel } from '../../src/ui/CreatorPanel'
import { GameMenu } from '../../src/ui/GameMenu'
import { PanelDock } from '../../src/ui/PanelDock'
import { TopBar } from '../../src/ui/TopBar'

// Characterization tests for T-053: the Thai markup must not change while the text moves to i18n.

const noop = () => undefined

const PROBLEMS: TileProblem[] = [
  'unknown_command', 'population_off', 'population_full', 'bad_choice', 'out_of_map', 'not_grass', 'outside_base',
  'in_shelter', 'shelter_entry', 'occupied', 'bush_crowded', 'someone_there', 'unknown_resource', 'not_food',
  'unknown_human', 'unknown_need', 'unknown_trait', 'out_of_range', 'no_human',
]

/** The seed is random and the maximum is formatted by the machine's locale, so both are blanked. */
function newGame(replacesWorld: boolean, onCancel: (() => void) | null): string {
  const markup = renderToStaticMarkup(createElement(NewGameDialog, { replacesWorld, onCancel, onStart: noop }))
  return markup.replace(/(type="number"[^>]*value=")\d+/, '$1SEED').replace(MAX_SEED.toLocaleString(), 'MAX_SEED')
}

describe('UI chrome markup (T-053 characterization)', () => {
  it('renders the game menu', () => {
    const props = { seed: 7, saveLabel: 'save', loadLabel: 'load', onClose: noop, onSave: noop, onExport: noop, onFile: noop, onNewGame: noop }
    expect(renderToStaticMarkup(createElement(GameMenu, props))).toMatchSnapshot()
  })

  it.each([true, false])('renders the top bar, autosave %s', (autosave) => {
    const props = { tick: 61, speed: SPEEDS[1]!, effectiveSpeed: autosave ? null : 1, population: 6, autosave, menuOpen: !autosave, menuButton: { current: null }, onOpenMenu: noop }
    expect(renderToStaticMarkup(createElement(TopBar, props))).toMatchSnapshot()
  })

  it('renders the panel dock with a panel open', () => {
    const items = [{ id: 'a', title: 'title', icon: User, content: 'content' }]
    const markup = renderToStaticMarkup(createElement(PanelDock, { items, openId: 'a', onOpen: noop }))
    expect(markup).toMatchSnapshot()
  })

  it('renders every Creator refusal message', () => {
    const props = { tool: 'select' as const, onTool: noop, newcomer: { sex: 'female' as const, archetype: 'hunter' as const }, onNewcomer: noop, population: false, human: undefined, bush: null, onIssue: () => null }
    const messages = PROBLEMS.map((problem) => /<output[^>]*>([^<]*)<\/output>/.exec(renderToStaticMarkup(createElement(CreatorPanel, { ...props, problem })))?.[1])
    expect(messages).toMatchSnapshot()
  })

  it.each([true, false])('renders the bottom bar, paused %s', (paused) => {
    const props = { paused, speed: SPEEDS[1]!, zoom: 2, onPause: noop, onSpeed: noop, onZoomIn: noop, onZoomOut: noop }
    expect(renderToStaticMarkup(createElement(BottomBar, props))).toMatchSnapshot()
  })

  it('renders the New Game dialog on first run and over a saved world', () => {
    expect(newGame(false, null)).toMatchSnapshot()
    expect(newGame(true, noop)).toMatchSnapshot()
  })
})
