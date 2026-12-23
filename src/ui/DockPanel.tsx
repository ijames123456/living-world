import { X } from 'lucide-react'
import type { RefObject } from 'react'
import { useMessages } from './i18n'
import type { DockItem } from './PanelDock'
import { BUTTON, ICON_BUTTON } from './styles'

interface Props {
  id: string
  item: DockItem
  /** How far each panel was scrolled, by panel id. */
  positions: RefObject<Map<string, number>>
  /** Phones only: the sheet fills the space instead of about half the screen. */
  tall: boolean
  onTall: (tall: boolean) => void
  onClose: () => void
}

/**
 * The title of the panel, the phone-only expand button and the close button.
 *
 * @param props - The panel, its height state and the two handlers.
 * @returns The header.
 */
function PanelHeader({ item, tall, onTall, onClose }: Readonly<Pick<Props, 'item' | 'tall' | 'onTall' | 'onClose'>>) {
  const m = useMessages()
  return (
    <header className="flex shrink-0 items-center gap-1 py-0.5 pr-0.5 pl-3">
      <h2 className="m-0 min-w-0 flex-1 text-sm font-semibold">{item.title}</h2>
      {!item.keepLow && (
        <button type="button" onClick={() => onTall(!tall)} className={`${BUTTON} min-w-11 rounded-md px-3 hover:bg-button-hover md:hidden`}>
          {tall ? m.app.shrinkPanel : m.app.expandPanel}
        </button>
      )}
      <button type="button" title={m.app.closePanel} aria-label={m.app.closePanel} onClick={onClose} className={ICON_BUTTON}>
        <X size={18} aria-hidden />
      </button>
    </header>
  )
}

/**
 * The open panel, scrolled back to where it was left. Under 768px it is a bottom sheet about half
 * the screen high, or tall on request, so the map above it stays visible.
 *
 * @param props - The section id, the panel, the scroll positions, the height state and the handlers.
 * @returns The panel section.
 */
export function DockPanel({ id, item, positions, tall, onTall, onClose }: Readonly<Props>) {
  const height = tall ? 'max-md:h-full' : 'max-md:max-h-[min(100%,50dvh)]'
  const width = item.twoColumn ? 'wide:w-165' : ''
  return (
    <section
      id={id}
      aria-label={item.title}
      className={`pointer-events-auto flex max-h-full min-h-0 w-80 min-w-0 flex-col pixel-frame bg-panel max-md:w-full ${height} ${width}`}
    >
      <PanelHeader item={item} tall={tall} onTall={onTall} onClose={onClose} />
      {/* The key gives each panel its own scroll position. */}
      <div
        key={item.id}
        ref={(node) => {
          if (node) node.scrollTop = positions.current.get(item.id) ?? 0
        }}
        onScroll={(event) => positions.current.set(item.id, event.currentTarget.scrollTop)}
        className="min-h-0 overflow-y-auto px-3 pb-3 text-sm"
      >
        {item.content}
      </div>
    </section>
  )
}
