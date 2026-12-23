import { HeartPulse, Sparkles, Sprout, TriangleAlert, Users, type LucideIcon } from 'lucide-react'
import type { LoggedEvent } from '../app/store'
import type { SimEvent } from '../simulation/engine/types'
import {
  EVENT_GROUPS,
  filterEvents,
  groupOf,
  involves,
  isSevere,
  type EventGroup,
} from './eventGroups'
import { useMessages } from './i18n'
import { logRows, type LogRow } from './logRows'
import type { Messages, NameOf } from './i18n/messages'
import { formatTime } from './time'

interface Props {
  /** Oldest first. */
  events: readonly LoggedEvent[]
  names: Readonly<Record<string, string>>
  /** The human selected in the Inspector; its events are highlighted. */
  selectedId?: string | null
  /** The groups that are on. Kept by the owner so the filter survives the panel closing. */
  active: ReadonlySet<EventGroup>
  onToggle: (group: EventGroup) => void
}

/**
 * The sentence for any event, in the given language.
 *
 * @param event - The event to describe.
 * @param messages - The language to write in.
 * @param nameOf - Turns a human id into a name.
 * @returns The sentence.
 */
function describe(event: SimEvent, messages: Messages, nameOf: NameOf): string {
  // The table is keyed by the event's own type, which TypeScript cannot follow through an index.
  const sentence = messages.event[event.type] as (event: SimEvent, nameOf: NameOf) => string
  return sentence(event, nameOf)
}

interface GroupStyle {
  Icon: LucideIcon
  /** Icon chip colours. */
  chip: string
  /** Filter button colours when on. */
  on: string
}

const GROUP_STYLES: Readonly<Record<EventGroup, GroupStyle>> = {
  body: { Icon: HeartPulse, chip: 'bg-amber-900 text-amber-200', on: 'aria-pressed:bg-amber-700' },
  social: { Icon: Users, chip: 'bg-sky-900 text-sky-200', on: 'aria-pressed:bg-sky-700' },
  life: { Icon: Sprout, chip: 'bg-emerald-900 text-emerald-200', on: 'aria-pressed:bg-emerald-700' },
  creator: { Icon: Sparkles, chip: 'bg-violet-900 text-violet-200', on: 'aria-pressed:bg-violet-700' },
}

/**
 * The filter row: one toggle per group, all on by default.
 *
 * @param props - The groups that are on and the toggle handler.
 * @returns The row of buttons.
 */
function GroupFilter({ active, onToggle }: Readonly<{ active: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void }>) {
  const m = useMessages()
  return (
    <fieldset aria-label={m.log.filterLabel} className="m-0 mb-2 flex min-w-0 flex-wrap gap-1 border-0 p-0">
      {EVENT_GROUPS.map((group) => {
        const { Icon, on } = GROUP_STYLES[group]
        return (
          <button
            type="button"
            key={group}
            aria-pressed={active.has(group)}
            onClick={() => onToggle(group)}
            className={`flex min-h-11 cursor-pointer items-center gap-1 rounded-md bg-button px-3 py-1 text-xs aria-[pressed=false]:hover:bg-button-hover aria-pressed:font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 ${on}`}
          >
            <Icon size={14} aria-hidden />
            {m.log.group[group]}
          </button>
        )
      })}
    </fieldset>
  )
}

/**
 * One row: time column, group icon, the sentence and, for a merged run, how many times it happened.
 * Severe rows are rose and bold; rows of the selected human get a sky bar.
 *
 * @param props - The row and whether the selected human took part.
 * @returns The list item.
 */
function EventRow({ row: { event, text, count }, mine }: Readonly<{ row: LogRow; mine: boolean }>) {
  const m = useMessages()
  const severe = isSevere(event)
  const group = groupOf(event)
  const { Icon, chip } = GROUP_STYLES[group]
  const tone = severe ? 'bg-rose-950 font-semibold text-rose-200' : 'bg-track text-fg'
  const bar = mine ? 'border-accent' : 'border-transparent'
  return (
    <li className={`grid grid-cols-[5.5rem_auto_1fr] items-start gap-2 rounded-lg border-l-4 px-2 py-1.5 ${tone} ${bar}`}>
      <time className="whitespace-nowrap pt-0.5 text-xs font-normal tabular-nums text-muted">{formatTime(event.tick, m)}</time>
      <span className={`flex size-6 items-center justify-center rounded-full ${severe ? 'bg-rose-800 text-rose-100' : chip}`}>
        {severe ? <TriangleAlert size={14} aria-hidden /> : <Icon size={14} aria-hidden />}
        <span className="sr-only">{m.log.group[group]}</span>
      </span>
      <span>
        {text}
        {count > 1 && (
          <>
            <span aria-hidden="true" className="ml-1 rounded bg-button px-1 text-xs font-semibold tabular-nums">×{count}</span>
            <span className="sr-only"> {m.log.repeated(count)}</span>
          </>
        )}
        {mine && <span className="ml-1 rounded bg-accent px-1 text-xs font-semibold text-accent-ink">{m.log.selected}</span>}
      </span>
    </li>
  )
}

/**
 * Body of the Event Log panel, newest first, with a group filter. The owner keeps the filter,
 * so it survives the panel closing.
 *
 * @param props - The events, oldest first, the names by human id, the selected human and the filter.
 * @returns The filter row and the event list, or a note when there is nothing to show.
 */
export function EventLog({ events, names, selectedId = null, active, onToggle }: Readonly<Props>) {
  const m = useMessages()
  /**
   * Looks up a name, falling back to the id.
   *
   * @param id - The human id.
   * @returns The name.
   */
  const nameOf = (id: string | undefined = '') => names[id] ?? id
  if (events.length === 0) return <p className="m-0 text-muted">{m.log.empty}</p>
  const shown = logRows(filterEvents(events, active).toReversed(), (event) => describe(event, m, nameOf))
  return (
    <div>
      <GroupFilter active={active} onToggle={onToggle} />
      {shown.length === 0 && <p className="m-0 text-muted">{m.log.emptyGroup}</p>}
      <ol className="m-0 list-none space-y-1 p-0 wrap-anywhere">
        {shown.map((row) => (
          <EventRow key={row.key} row={row} mine={involves(row.event, selectedId)} />
        ))}
      </ol>
    </div>
  )
}
