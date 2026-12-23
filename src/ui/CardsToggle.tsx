import { ChevronDown, ChevronUp } from 'lucide-react'
import { useMessages } from './i18n'
import { CONTROL, SURFACE } from './styles'

/**
 * Hides or shows the card row. The label says what a press does, so there is no pressed state.
 *
 * @param props - Whether the cards are shown and the press handler.
 * @returns The button.
 */
export function CardsToggle({ shown, onToggle }: Readonly<{ shown: boolean; onToggle: () => void }>) {
  const m = useMessages()
  const label = shown ? m.cards.hide : m.cards.show
  const Icon = shown ? ChevronDown : ChevronUp
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onToggle}
      className={`${CONTROL} ${SURFACE} pointer-events-auto my-1 ml-1 flex w-16 shrink-0 flex-col items-center justify-center p-1 text-center text-xs leading-tight text-muted hover:bg-button`}
    >
      <Icon size={20} aria-hidden />
      <span>{label}</span>
    </button>
  )
}
