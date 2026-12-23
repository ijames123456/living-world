import { Clock, Pause, Play } from 'lucide-react'
import { SPEEDS, type Speed } from '../app/store'
import { ICON_BUTTON, TOGGLE } from './styles'
import { useMessages } from './i18n'
import { formatEffectiveSpeed, formatTime } from './time'

interface Props {
  tick: number
  paused: boolean
  speed: Speed
  effectiveSpeed: number | null
  onPause: (paused: boolean) => void
  onSpeed: (speed: Speed) => void
}

/**
 * The clock, the pause button and the speed buttons, as cells of the bottom bar's grid. The note
 * about a world falling behind sits under the clock, inside a box of fixed size.
 *
 * @param props - The tick, pause state, chosen and real speed, and the change handlers.
 * @returns The three cells.
 */
export function TimeControls({ tick, paused, speed, effectiveSpeed, onPause, onSpeed }: Readonly<Props>) {
  const m = useMessages()
  const pauseLabel = paused ? m.controls.resume : m.controls.pause
  return (
    <>
      <ClockBox tick={tick} behind={formatEffectiveSpeed(speed, effectiveSpeed, m)} />
      <button
        type="button"
        title={pauseLabel}
        aria-label={pauseLabel}
        onClick={() => onPause(!paused)}
        className={`${ICON_BUTTON} col-start-2 row-start-2 md:row-start-1`}
      >
        {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
      </button>
      <SpeedPicker speed={speed} onSpeed={onSpeed} />
    </>
  )
}

/**
 * The world date and time, with the real speed under it when the world falls behind.
 *
 * @param props - The tick and the behind note, or null when the world keeps up.
 * @returns The clock cell.
 */
function ClockBox({ tick, behind }: Readonly<{ tick: number; behind: string | null }>) {
  const m = useMessages()
  return (
    <div className="col-start-1 row-start-2 flex h-11 min-w-0 flex-col justify-center md:row-start-1 md:w-44">
      <span className="flex items-center gap-1.5 text-sm leading-5 font-semibold whitespace-nowrap tabular-nums md:text-base">
        <Clock size={16} aria-hidden />
        {formatTime(tick, m)}
      </span>
      {behind !== null && (
        <span className="pl-5.5 text-xs leading-4 whitespace-nowrap tabular-nums text-orange-300">{behind}</span>
      )}
    </div>
  )
}

/**
 * The speed buttons as one segmented strip; a row of its own on narrow screens.
 *
 * @param props - The chosen speed and the change handler.
 * @returns The fieldset.
 */
function SpeedPicker({ speed, onSpeed }: Readonly<Pick<Props, 'speed' | 'onSpeed'>>) {
  const m = useMessages()
  return (
    <fieldset
      aria-label={m.controls.speed}
      className="col-span-3 col-start-1 row-start-1 m-0 flex min-w-0 gap-0.5 border-0 p-0 md:col-span-1 md:col-start-3"
    >
      {SPEEDS.map((value) => (
        <button
          type="button"
          key={value}
          aria-pressed={speed === value}
          onClick={() => onSpeed(value)}
          className={`${TOGGLE} min-w-0 flex-1 rounded-xs px-0 tabular-nums first:rounded-l-md last:rounded-r-md md:min-w-9 md:flex-none`}
        >
          {value}×
        </button>
      ))}
    </fieldset>
  )
}
