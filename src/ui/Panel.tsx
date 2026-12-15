import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  icon: LucideIcon
  open: boolean
  onToggle: () => void
  children: ReactNode
}

/** An information panel whose body the Creator can open and close. */
export function Panel({ title, icon: Icon, open, onToggle, children }: Props) {
  return (
    <section className="flex min-h-0 flex-col rounded-lg border border-slate-700 bg-slate-900/90 text-slate-100 shadow-lg backdrop-blur">
      <h2 className="m-0 text-sm font-semibold">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-800"
        >
          <Icon size={16} aria-hidden />
          <span className="flex-1">{title}</span>
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
        </button>
      </h2>
      {open && <div className="min-h-0 overflow-y-auto px-3 pb-3 text-sm">{children}</div>}
    </section>
  )
}
