import type { LucideIcon } from 'lucide-react'
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { DockPanel } from './DockPanel'
import { useMessages } from './i18n'
import { CONTROL } from './styles'

export interface DockItem {
  id: string
  title: string
  icon: LucideIcon
  content: ReactNode
  /** About 660px wide on wide screens, for two columns. */
  twoColumn?: boolean
  /** Stays low on phones, so the map stays tappable: no expand button. */
  keepLow?: boolean
}

interface Props {
  items: readonly DockItem[]
  /** The open panel, or null when all are closed. The owner keeps it, so it can react to a change. */
  openId: string | null
  onOpen: (id: string | null) => void
}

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

interface NavProps extends Pick<Props, 'items' | 'openId'> {
  navRef: RefObject<HTMLElement | null>
  panelId: string
  onPress: (id: string) => void
}

/**
 * The bar of dock buttons.
 *
 * @param props - The panels, the open one, the id its section has and the press handler.
 * @returns The navigation.
 */
function DockNav({ navRef, items, openId, panelId, onPress }: Readonly<NavProps>) {
  const m = useMessages()
  return (
    <nav
      ref={navRef}
      aria-label={m.app.panels}
      className="pointer-events-auto grid shrink-0 grid-cols-4 gap-1 pixel-frame bg-panel p-1 max-wide:order-3 max-wide:-mx-3 max-wide:-mb-3 wide:flex wide:self-start wide:justify-self-end"
    >
      {items.map((item) => (
        <DockButton key={item.id} item={item} controls={item.id === openId ? panelId : undefined} onClick={() => onPress(item.id)} />
      ))}
    </nav>
  )
}

/**
 * The panel buttons and the open panel: a row at the top right on wide screens, a tab bar along
 * the bottom otherwise. Every panel is closed on load; only one is open at a time, and its own
 * button or its close button closes it. The parent lays out the two parts it returns.
 *
 * @param props - The panels, the open one and the handler that changes it.
 * @returns The button bar and the area the open panel sits in.
 */
export function PanelDock({ items, openId, onOpen }: Readonly<Props>) {
  const panelId = useId()
  const nav = useRef<HTMLElement>(null)
  const positions = useRef(new Map<string, number>())
  const [tallId, setTallId] = useState<string | null>(null)
  const open = items.find((item) => item.id === openId)
  // An armed Creator tool lowers the sheet for good: disarming must not raise it again by itself.
  if (open?.keepLow && tallId !== null) setTallId(null)
  /** Opens or closes a panel; the next one starts at half height again. @param id - The panel, or null. */
  const change = (id: string | null) => {
    setTallId(null)
    onOpen(id)
  }
  /** Closes the panel from its own header, leaving focus on the button that opens it again. */
  const close = () => {
    nav.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
    change(null)
  }
  return (
    <>
      <DockNav navRef={nav} items={items} openId={openId} panelId={panelId} onPress={(id) => change(toggledPanel(openId, id))} />
      <div className="flex min-h-0 flex-1 items-end justify-end max-wide:order-1 wide:col-span-2 wide:items-start wide:justify-self-stretch">
        {open && (
          <DockPanel
            id={panelId}
            item={open}
            positions={positions}
            tall={tallId === open.id && !open.keepLow}
            onTall={(tall) => setTallId(tall ? open.id : null)}
            onClose={close}
          />
        )}
      </div>
    </>
  )
}
