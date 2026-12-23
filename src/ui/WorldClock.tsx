import { Clock } from 'lucide-react'
import { useMessages } from './i18n'
import { formatTime } from './time'

/**
 * The world date and time, with the real speed under it when the world falls behind. The box has a
 * fixed height, so the note does not move anything when it appears.
 *
 * @param props - The tick and the behind note, or null when the world keeps up.
 * @returns The clock.
 */
export function WorldClock({ tick, behind }: Readonly<{ tick: number; behind: string | null }>) {
  const m = useMessages()
  return (
    <div className="flex h-11 flex-col justify-center max-wide:ml-auto">
      <span className="flex items-center gap-1.5 text-sm leading-5 font-semibold whitespace-nowrap tabular-nums">
        <Clock size={16} aria-hidden />
        {formatTime(tick, m)}
      </span>
      {behind !== null && (
        <span className="pl-5.5 text-xs leading-4 whitespace-nowrap tabular-nums text-orange-300">{behind}</span>
      )}
    </div>
  )
}
