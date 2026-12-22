import { useEffect, useRef, useState, type RefObject } from 'react'
import { escapeAction, holdPause } from './menuControl'
import type { SimulationStore } from './store'

/**
 * Holds the pause while the menu or the New Game dialog is open.
 *
 * @param store - The store to pause.
 * @param busy - Whether one of them is open.
 */
function usePauseWhile(store: SimulationStore, busy: boolean): void {
  useEffect(() => (busy ? holdPause(store) : undefined), [store, busy])
}

/**
 * Returns focus to an element once the menu and the New Game dialog are both closed.
 *
 * @param busy - Whether one of them is open.
 * @param target - The element to focus.
 */
function useReturnFocus(busy: boolean, target: RefObject<HTMLElement | null>): void {
  const wasBusy = useRef(false)
  useEffect(() => {
    if (wasBusy.current && !busy) target.current?.focus()
    wasBusy.current = busy
  }, [busy, target])
}

interface EscapeKeyOptions {
  store: SimulationStore
  menuOpen: boolean
  newGameOpen: boolean
  setMenuOpen: (open: boolean) => void
}

/**
 * Whether the key came from a form field.
 *
 * @param target - The element that got the key.
 * @returns True for an input, select or textarea.
 */
function isFormField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.matches('input, select, textarea')
}

/**
 * The only Esc handler of the game screen. It listens in the capture phase, so it reads what is
 * open before the New Game dialog's own listener closes it.
 *
 * @param options - The store, what is open and the menu setter.
 */
function useEscapeKey({ store, menuOpen, newGameOpen, setMenuOpen }: EscapeKeyOptions): void {
  useEffect(() => {
    /**
     * Runs the one action Esc has right now.
     *
     * @param event - The key press.
     */
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const action = escapeAction({ newGameOpen, menuOpen, tool: store.toolMode(), typing: isFormField(event.target) })
      if (action === 'newGame' || action === 'none') return
      // Also stops the browser from closing a dialog this same press is about to open.
      event.preventDefault()
      if (event.repeat) return
      if (action === 'endTool') store.setTool('select')
      else setMenuOpen(action === 'openMenu')
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [store, menuOpen, newGameOpen, setMenuOpen])
}

/**
 * The state of the game menu: open or not, the pause it holds, Esc, and focus on its button.
 *
 * @param store - The running store.
 * @param newGameOpen - Whether the New Game dialog is open.
 * @returns Whether the menu is open, its setter and the ref of the menu button.
 */
export function useGameMenu(store: SimulationStore, newGameOpen: boolean) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const busy = open || newGameOpen
  usePauseWhile(store, busy)
  useReturnFocus(busy, button)
  useEscapeKey({ store, menuOpen: open, newGameOpen, setMenuOpen: setOpen })
  return { open, setOpen, button }
}
