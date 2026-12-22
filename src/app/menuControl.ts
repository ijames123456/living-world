import type { SimulationStore, ToolMode } from './store'

/** What one press of Esc does. `newGame` means the New Game dialog handles it itself, `none` leaves the key alone. */
export type EscapeAction = 'newGame' | 'closeMenu' | 'endTool' | 'openMenu' | 'none'

export interface EscapeState {
  newGameOpen: boolean
  menuOpen: boolean
  tool: ToolMode
  /** The key was pressed inside a form field. */
  typing?: boolean
}

/**
 * Picks the single thing Esc does, in the order: New Game dialog, menu, Creator tool, open the menu.
 * A form field keeps Esc from opening the menu.
 *
 * @param state - What is open and which tool is armed.
 * @returns The action.
 */
export function escapeAction({ newGameOpen, menuOpen, tool, typing = false }: EscapeState): EscapeAction {
  if (newGameOpen) return 'newGame'
  if (menuOpen) return 'closeMenu'
  if (tool !== 'select') return 'endTool'
  return typing ? 'none' : 'openMenu'
}

/**
 * Pauses the world for as long as the hold lasts.
 *
 * @param store - The store to pause.
 * @returns Releases the hold: a world that was running runs again, a paused one stays paused.
 */
export function holdPause(store: Pick<SimulationStore, 'getSnapshot' | 'setPaused'>): () => void {
  const wasPaused = store.getSnapshot().paused
  store.setPaused(true)
  return () => store.setPaused(wasPaused)
}
