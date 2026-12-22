import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SPEEDS } from '../../src/app/store'
import { NewGameDialog } from '../../src/app/NewGameDialog'
import { BottomBar } from '../../src/ui/BottomBar'
import { GameMenu } from '../../src/ui/GameMenu'
import { TopBar } from '../../src/ui/TopBar'

// Characterization tests for T-052: the Thai markup must not change while the text moves to i18n.

const noop = () => undefined

/** The dialog rolls a random seed, so its value is blanked. */
function newGame(replacesWorld: boolean, onCancel: (() => void) | null): string {
  const markup = renderToStaticMarkup(createElement(NewGameDialog, { replacesWorld, onCancel, onStart: noop }))
  return markup.replace(/(type="number"[^>]*value=")\d+/, '$1SEED')
}

describe('UI chrome markup (T-052 characterization)', () => {
  it('renders the game menu', () => {
    const props = { saveLabel: 'save', loadLabel: 'load', onClose: noop, onSave: noop, onExport: noop, onFile: noop, onNewGame: noop }
    expect(renderToStaticMarkup(createElement(GameMenu, props))).toMatchSnapshot()
  })

  it('renders the top bar with autosave off', () => {
    const props = { seed: 7, autosave: false, menuOpen: false, menuButton: { current: null }, onOpenMenu: noop }
    expect(renderToStaticMarkup(createElement(TopBar, props))).toMatchSnapshot()
  })

  it.each([true, false])('renders the bottom bar, paused %s', (paused) => {
    const props = { tick: 61, paused, speed: SPEEDS[1]!, effectiveSpeed: 2, zoom: 2, onPause: noop, onSpeed: noop, onZoomIn: noop, onZoomOut: noop }
    expect(renderToStaticMarkup(createElement(BottomBar, props))).toMatchSnapshot()
  })

  it('renders the New Game dialog on first run and over a saved world', () => {
    expect(newGame(false, null)).toMatchSnapshot()
    expect(newGame(true, noop)).toMatchSnapshot()
  })
})
