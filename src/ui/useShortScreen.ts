import { useSyncExternalStore } from 'react'

/** A short screen: under 600px tall, the same limit as the `cramped` CSS variant. */
const SHORT_SCREEN = '(height < 37.5rem)'

/**
 * Calls back when the screen becomes short or stops being short.
 *
 * @param onChange - The callback.
 * @returns Stops listening.
 */
function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(SHORT_SCREEN)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Whether the screen is short, kept current on resize and rotation.
 *
 * @returns True under 600px of height; false where there is no screen.
 */
export function useShortScreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(SHORT_SCREEN).matches,
    () => false,
  )
}

/**
 * Whether the card row is shown: the user's choice, else the default for the screen.
 *
 * @param choice - What the toggle last set, or null when it was never pressed.
 * @param short - Whether the screen is short.
 * @returns True to show the cards.
 */
export function cardsShown(choice: boolean | null, short: boolean): boolean {
  return choice ?? !short
}
