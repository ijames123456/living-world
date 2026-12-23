import { useState, type FocusEvent, type UIEvent } from 'react'
import { heldOrder } from './cardList'

/**
 * Whether two id lists are the same, in the same order.
 *
 * @param a - One list.
 * @param b - The other list.
 * @returns True when they match.
 */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index])
}

/**
 * The card order, frozen while the user is on the row: pointer over it, keyboard focus in it, or
 * scrolled away from its start.
 *
 * @param latest - The ids in their wanted order.
 * @returns The ids to show and the handlers for the row element.
 */
export function useHeldOrder(latest: readonly string[]) {
  const [shown, setShown] = useState(latest)
  const [hovered, setHovered] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  // The id, not a flag: a focused card that dies sends no blur, and must not keep the order held.
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const held = hovered || scrolled || (focusedId !== null && latest.includes(focusedId))
  const order = heldOrder(shown, latest, held)
  // Adjusting state during render: React renders again at once, before painting.
  if (!sameIds(order, shown)) setShown(order)
  /**
   * Holds or releases by focus. Mouse and touch also focus a button; only keyboard focus holds,
   * the pointer has its own rule.
   *
   * @param event - The focus event of a card.
   */
  const onFocus = ({ target }: FocusEvent<HTMLElement>) => {
    setFocusedId(target.matches(':focus-visible') ? (target.dataset.humanId ?? null) : null)
  }
  const handlers = {
    onFocus,
    /** Releases the focus hold. */
    onBlur: () => setFocusedId(null),
    /** Holds while the pointer is over the row. */
    onPointerEnter: () => setHovered(true),
    /** Releases the pointer hold. */
    onPointerLeave: () => setHovered(false),
    /**
     * Holds while the row is scrolled.
     *
     * @param event - The scroll of the row.
     */
    onScroll: (event: UIEvent<HTMLElement>) => setScrolled(event.currentTarget.scrollLeft > 0),
  }
  return { order, handlers }
}
