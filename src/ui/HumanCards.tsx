import { useState } from 'react'
import type { HumanView } from '../app/store'
import { humanCards } from './cardList'
import { CardRow } from './CardRow'
import { CardsToggle } from './CardsToggle'
import { useMessages } from './i18n'
import { cardsShown, useShortScreen } from './useShortScreen'

interface Props {
  humans: readonly HumanView[]
  /** Current world tick. */
  tick: number
  /** Ticks of alarm after a wolf bite; absent without wolves. */
  alarmTicks?: number
  hpMax: number
  selectedId: string | null
  onSelect: (id: string) => void
  onFollow: (following: boolean) => void
}

/**
 * The card area along the bottom: the toggle at the left edge and, unless hidden, one card per
 * human. Cards are shown at first, except on a short screen; the toggle's choice wins after that.
 *
 * @param props - The humans, the watch limits, the selection and the handlers.
 * @returns The area, or null when nobody is alive.
 */
export function HumanCards({ selectedId, onSelect, onFollow, ...input }: Readonly<Props>) {
  const m = useMessages()
  const [choice, setChoice] = useState<boolean | null>(null)
  const shown = cardsShown(choice, useShortScreen())
  if (input.humans.length === 0) return null
  return (
    <section aria-label={m.cards.region} className="flex min-w-0 items-stretch gap-1">
      <CardsToggle shown={shown} onToggle={() => setChoice(!shown)} />
      {shown && <CardRow cards={humanCards(input)} selectedId={selectedId} onSelect={onSelect} onFollow={onFollow} />}
    </section>
  )
}
