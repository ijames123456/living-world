import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Speed } from '../../src/app/store'
import { GameMenu } from '../../src/ui/GameMenu'
import { TopBar } from '../../src/ui/TopBar'

const noop = () => undefined

/** The top bar markup on day 2 with the given clock speed and autosave state. */
function topBar(speed: Speed, effectiveSpeed: number | null, autosave = true): string {
  const props = { tick: 1501, speed, effectiveSpeed, population: 6, autosave, menuOpen: false, menuButton: { current: null }, onOpenMenu: noop }
  return renderToStaticMarkup(createElement(TopBar, props))
}

describe('TopBar (D-102)', () => {
  it('shows the day, time and population, and no seed', () => {
    const markup = topBar(1, null)
    expect(markup).toContain('วันที่ 2 01:01')
    expect(markup).toContain('ประชากร <b class="text-fg tabular-nums">6</b>')
    expect(markup).not.toContain('Seed')
  })

  it('notes the real speed only when the world falls behind', () => {
    expect(topBar(16, 16)).not.toContain('ได้จริง')
    expect(topBar(16, 8)).toContain('ได้จริง ~8×')
  })

  it('warns when autosave is off', () => {
    expect(topBar(1, null)).not.toContain('ไม่บันทึกอัตโนมัติ')
    expect(topBar(1, null, false)).toContain('ไม่บันทึกอัตโนมัติ')
  })

  it('shows the seed in the game menu', () => {
    const props = { seed: 983218, saveLabel: 's', loadLabel: 'l', onClose: noop, onSave: noop, onExport: noop, onFile: noop, onNewGame: noop }
    expect(renderToStaticMarkup(createElement(GameMenu, props))).toContain('Seed: 983218')
  })
})
