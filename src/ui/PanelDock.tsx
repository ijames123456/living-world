import type { LucideIcon } from 'lucide-react'
import { useId, useRef, type ReactNode, type RefObject } from 'react'
import { useMessages } from './i18n'
import { CONTROL } from './styles'

export interface DockItem {
  id: string
  title: string
  icon: LucideIcon
  content: ReactNode
}

interface Props {
  items: readonly DockItem[]
  /** The open panel, or null when all are closed. The owner keeps it, so it can react to a change. */
  openId: string | null
  onOpen: (id: string | null) => void
}

/** How far each panel was scrolled, by panel id. */
type ScrollPositions = RefObject<Map<string, number>>

/**
 * What a press on a dock button leaves open: that panel, or nothing when it was the open one.
 *
 * @param openId - The panel open now, or null.
 * @param id - The panel of the pressed button.
 * @returns The panel to open, or null to close.
 */
export function toggledPanel(openId: string | null, id: string): string | null {
  return openId === id ? null : id
}

interface ButtonProps {
  item: DockItem
  /** The id of the panel section while this button's panel is open, else undefined. */
  controls: string | undefined
  onClick: () => void
}

/**
 * One dock button: icon above its label on the tab bar, beside it on wide screens.
 *
 * @param props - The panel, the id it controls while open and the press handler.
 * @returns The button.
 */
function DockButton({ item: { title, icon: Icon }, controls, onClick }: Readonly<ButtonProps>) {
  return (
    <button
      type="button"
      aria-expanded={controls !== undefined}
      aria-controls={controls}
      onClick={onClick}
      className={`${CONTROL} flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md p-1 text-center text-xs leading-tight text-muted aria-[expanded=false]:hover:bg-button aria-expanded:bg-accent aria-expanded:font-semibold aria-expanded:text-accent-ink wide:flex-row wide:gap-2 wide:px-3 wide:text-sm`}
    >
      <Icon size={20} aria-hidden className="shrink-0" />
      <span>{title}</span>
    </button>
  )
}

/**
 * The open panel, scrolled back to where it was left. Under 768px its height is capped so the
 * middle of the map, where the camera puts a followed human or a shelter, stays visible.
 *
 * @param props - The section id, the panel and the remembered scroll positions.
 * @returns The panel section.
 */
function DockPanel({ id, item, positions }: Readonly<{ id: string; item: DockItem; positions: ScrollPositions }>) {
  return (
    <section
      id={id}
      aria-label={item.title}
      className="pointer-events-auto flex max-h-full min-h-0 w-80 min-w-0 flex-col pixel-frame bg-panel max-md:max-h-[min(100%,max(8rem,calc(50dvh-12.5rem)))] max-md:w-full"
    >
      <h2 className="m-0 px-3 py-2 text-sm font-semibold">{item.title}</h2>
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

/**
 * The panel buttons and the open panel: a row at the top right on wide screens, a tab bar along
 * the bottom otherwise. Every panel is closed on load; only one is open at a time, and its own
 * button closes it. The parent lays out the two parts it returns.
 *
 * @param props - The panels, the open one and the handler that changes it.
 * @returns The button bar and the area the open panel sits in.
 */
export function PanelDock({ items, openId, onOpen }: Readonly<Props>) {
  const m = useMessages()
  const panelId = useId()
  const positions = useRef(new Map<string, number>())
  const open = items.find((item) => item.id === openId)
  return (
    <>
      <nav
        aria-label={m.app.panels}
        className="pointer-events-auto grid shrink-0 grid-cols-4 gap-1 pixel-frame bg-panel p-1 max-wide:order-3 max-wide:-mx-3 max-wide:-mb-3 wide:flex wide:self-start wide:justify-self-end"
      >
        {items.map((item) => (
          <DockButton
            key={item.id}
            item={item}
            controls={item.id === openId ? panelId : undefined}
            onClick={() => onOpen(toggledPanel(openId, item.id))}
          />
        ))}
      </nav>
      <div className="flex min-h-0 flex-1 items-end justify-end max-wide:order-1 wide:col-span-2 wide:items-start wide:justify-self-stretch">
        {open && <DockPanel id={panelId} item={open} positions={positions} />}
      </div>
    </>
  )
}
