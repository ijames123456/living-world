import { describe, expect, it } from 'vitest'
import { escapeAction, holdPause } from '../../src/app/menuControl'
import { DEFAULT_OPTIONS, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'

const newStore = () => new SimulationStore(createWorld({ seed: 1, sim: toSimConfig(DEFAULT_OPTIONS) }), 10, () => 0)

describe('escapeAction', () => {
  it('leaves Esc to the New Game dialog before anything else', () => {
    expect(escapeAction({ newGameOpen: true, menuOpen: true, tool: 'place_food' })).toBe('newGame')
  })

  it('closes the menu before ending a tool', () => {
    expect(escapeAction({ newGameOpen: false, menuOpen: true, tool: 'move_human' })).toBe('closeMenu')
  })

  it.each(['place_food', 'move_human', 'add_human'] as const)('ends the %s tool before opening the menu', (tool) => {
    expect(escapeAction({ newGameOpen: false, menuOpen: false, tool })).toBe('endTool')
  })

  it('opens the menu when nothing else is open', () => {
    expect(escapeAction({ newGameOpen: false, menuOpen: false, tool: 'select' })).toBe('openMenu')
  })

  it('does not open the menu from a form field, but still ends a tool', () => {
    const typing = { newGameOpen: false, menuOpen: false, typing: true }
    expect(escapeAction({ ...typing, tool: 'select' })).toBe('none')
    expect(escapeAction({ ...typing, tool: 'add_human' })).toBe('endTool')
  })
})

describe('holdPause', () => {
  it('pauses a running world and runs it again on release', () => {
    const store = newStore()
    const release = holdPause(store)
    expect(store.getSnapshot().paused).toBe(true)
    release()
    expect(store.getSnapshot().paused).toBe(false)
  })

  it('keeps a paused world paused on release', () => {
    const store = newStore()
    store.setPaused(true)
    holdPause(store)()
    expect(store.getSnapshot().paused).toBe(true)
  })
})
