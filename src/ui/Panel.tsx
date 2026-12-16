import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'

interface Props {
  title: string
  icon: LucideIcon
  open: boolean
  onToggle: () => void
  /** Keeps its full height when space is short; the others shrink and scroll. */
  fixed?: boolean
  /** Keeps room for controls when space is short; the column scrolls instead. */
  tall?: boolean
  children: ReactNode
}

/** An information panel whose body the Creator can open and close. */
export function Panel({ title, icon: Icon, open, onToggle, fixed = false, tall = false, children }: Readonly<Props>) {
  // A closed panel is only its header. An open one that may shrink keeps a little body.
  const bodyId = useId()
  let size = tall ? 'min-h-72' : 'min-h-20'
  if (fixed || !open) size = 'shrink-0'
  return (
    <section className={`flex ${size} flex-col rounded-lg border border-slate-700 bg-slate-900/90 text-slate-100 shadow-lg backdrop-blur`}>
      <h2 className="m-0 text-sm font-semibold">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          onClick={onToggle}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-800"
        >
          <Icon size={16} aria-hidden />
          <span className="flex-1">{title}</span>
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
        </button>
      </h2>
      {open && (
        <section id={bodyId} aria-label={title} className="min-h-0 overflow-y-auto px-3 pb-3 text-sm">
          {children}
        </section>
      )}
    </section>
  )
}
