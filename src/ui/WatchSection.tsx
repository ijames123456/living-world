import { BUTTON } from './styles'
import type { WatchEntry } from './watchList'

interface Props {
  entries: readonly WatchEntry[]
  onSelect: (id: string) => void
  onFollow: (following: boolean) => void
}

/**
 * The "worth watching now" list: one button per human, which selects it and turns camera follow on.
 *
 * @param props - The entries and the select and follow handlers.
 * @returns The section, or null when there are no entries.
 */
export function WatchSection({ entries, onSelect, onFollow }: Readonly<Props>) {
  if (entries.length === 0) return null
  return (
    <section aria-label="น่าจับตาตอนนี้" className="mb-3 space-y-0.5">
      <h3 className="m-0 text-xs font-semibold text-slate-400">น่าจับตาตอนนี้</h3>
      {entries.map(({ id, name, reason }) => (
        <button
          type="button"
          key={id}
          onClick={() => {
            // Order matters: following needs a selected human.
            onSelect(id)
            onFollow(true)
          }}
          className={`${BUTTON} flex w-full items-center justify-between gap-2 rounded-md px-3 text-left hover:bg-slate-600`}
        >
          <strong>{name}</strong>
          <span className="text-slate-300">{reason}</span>
        </button>
      ))}
    </section>
  )
}
