import type { LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

export interface RailItem {
  id: string
  title: string
  icon: LucideIcon
  content: ReactNode
}

interface Props {
  items: readonly RailItem[]
  /** The open panel, or null when all are closed. The owner keeps it, so it can react to a change. */
  openId: string | null
  onOpen: (id: string | null) => void
}

/**
 * Icon buttons on the right edge, one per information panel. Every panel is
 * closed on load; only one is open at a time, and its own button closes it.
 */
export function SideRail({ items, openId, onOpen }: Readonly<Props>) {
  const panelId = useId()
  const open = items.find((item) => item.id === openId)
  return (
    <div className="flex min-h-0 max-w-full items-start gap-2">
      {open && (
        <section
          id={panelId}
          aria-label={open.title}
          className="pointer-events-auto flex max-h-full min-h-0 w-80 min-w-0 flex-col rounded-lg border border-slate-700 bg-slate-900/90 shadow-lg backdrop-blur"
        >
          <h2 className="m-0 px-3 py-2 text-sm font-semibold">{open.title}</h2>
          {/* The key gives each panel its own scroll position. */}
          <div key={open.id} className="min-h-0 overflow-y-auto px-3 pb-3 text-sm">
            {open.content}
          </div>
        </section>
      )}
      <nav
        aria-label="แผงข้อมูล"
        className="pointer-events-auto flex shrink-0 flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/90 p-1 shadow-lg backdrop-blur"
      >
        {items.map(({ id, title, icon: Icon }) => (
          <button
            type="button"
            key={id}
            title={title}
            aria-label={title}
            aria-expanded={id === openId}
            aria-controls={id === openId ? panelId : undefined}
            onClick={() => onOpen(id === openId ? null : id)}
            className="cursor-pointer rounded-md p-2 text-slate-300 hover:bg-slate-700 aria-expanded:bg-emerald-700 aria-expanded:text-white"
          >
            <Icon size={20} aria-hidden />
          </button>
        ))}
      </nav>
    </div>
  )
}
