import { useMessages } from './i18n'
import type { CardView } from './cardList'
import { meterClass } from './meterStyles'
import { CONTROL } from './styles'
import { useHeldOrder } from './useHeldOrder'

interface Props {
  cards: readonly CardView[]
  selectedId: string | null
  onSelect: (id: string) => void
  onFollow: (following: boolean) => void
}

interface CardProps {
  card: CardView
  selected: boolean
  onClick: () => void
}

/**
 * The lowest need of a card: its name, number and meter. Critical is written out, not only coloured.
 *
 * @param props - The need and whether the card is selected, which changes the text colour.
 * @returns The two lines.
 */
function CardNeed({ need, selected }: Readonly<{ need: CardView['need']; selected: boolean }>) {
  const m = useMessages()
  const alert = selected ? 'font-bold text-rose-900' : 'font-bold text-rose-400'
  return (
    <>
      <span className={`flex justify-between gap-1 ${need.critical ? alert : ''}`}>
        <span className="truncate">
          {m.need[need.kind]} <span className="tabular-nums">{need.value}</span>
        </span>
        {need.critical && <span className="shrink-0">{m.inspector.critical}</span>}
      </span>
      <meter aria-hidden min={0} max={100} value={need.value} className={`${meterClass(need.critical)} border border-edge`} />
    </>
  )
}

/**
 * One human: name, watch reason or activity, and lowest need. A watched card has an amber frame;
 * the selected one is gold.
 *
 * @param props - The card, whether it is selected and the press handler.
 * @returns The list item with its button.
 */
function HumanCard({ card: { id, name, reason, activity, need }, selected, onClick }: Readonly<CardProps>) {
  const m = useMessages()
  const frame = reason ? 'border-amber-400!' : ''
  const tone = selected ? 'bg-accent text-accent-ink' : 'bg-panel hover:bg-button'
  const reasonTone = selected ? 'font-semibold' : 'font-semibold text-amber-300'
  return (
    <li className="flex shrink-0">
      <button
        type="button"
        data-human-id={id}
        aria-pressed={selected}
        onClick={onClick}
        className={`${CONTROL} pixel-frame ${tone} ${frame} flex w-40 flex-col gap-0.5 px-2 py-1 text-left text-xs leading-snug`}
      >
        <strong className="truncate text-sm">{name}</strong>
        <span className={`truncate ${reason ? reasonTone : ''}`}>{reason ? m.watch.reason[reason] : m.activity[activity]}</span>
        <CardNeed need={need} selected={selected} />
      </button>
    </li>
  )
}

/**
 * The human cards, scrolling sideways. A press selects the human and turns camera follow on
 * (D-096). It owns the held order, so hiding the cards also releases it.
 *
 * @param props - The cards in their wanted order, the selection and the handlers.
 * @returns The list.
 */
export function CardRow({ cards, selectedId, onSelect, onFollow }: Readonly<Props>) {
  const byId = new Map(cards.map((card) => [card.id, card]))
  const { order, handlers } = useHeldOrder(cards.map((card) => card.id))
  return (
    // The padding keeps the frames and the focus ring inside the scroll box.
    <ul {...handlers} className="pointer-events-auto m-0 mx-auto flex min-w-0 list-none gap-2 overflow-x-auto p-1 scheme-dark">
      {order.map((id) => {
        const card = byId.get(id)
        if (!card) return null
        return (
          <HumanCard
            key={id}
            card={card}
            selected={id === selectedId}
            onClick={() => {
              // Order matters: following needs a selected human.
              onSelect(id)
              onFollow(true)
            }}
          />
        )
      })}
    </ul>
  )
}
