import { Clock, Pause, Play } from 'lucide-react'
import { SPEEDS, type Speed } from '../app/store'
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
 * The clock, the pause button and the speed buttons, with a note when the world falls behind the chosen speed.
 *
 * @param props - The tick, pause state, chosen and real speed, and the change handlers.
 * @returns The time controls.
 */
export function TimeControls({ tick, paused, speed, effectiveSpeed, onPause, onSpeed }: Readonly<Props>) {
  const behind = formatEffectiveSpeed(speed, effectiveSpeed)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums">
        <Clock size={16} aria-hidden />
        {formatTime(tick)}
      </span>
      <button
        type="button"
        title={paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}
        aria-label={paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}
        onClick={() => onPause(!paused)}
        className="cursor-pointer rounded-md bg-slate-700 p-1.5 hover:bg-slate-600"
      >
        {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
      </button>
      <fieldset aria-label="ความเร็วเวลา" className="m-0 flex min-w-0 flex-wrap gap-1 border-0 p-0">
        {SPEEDS.map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={speed === value}
            onClick={() => onSpeed(value)}
            className="cursor-pointer rounded-md bg-slate-700 px-2 py-1 text-xs tabular-nums hover:bg-slate-600 aria-pressed:bg-emerald-700 aria-pressed:font-semibold"
          >
            {value}×
          </button>
        ))}
      </fieldset>
      {behind !== null && (
        <span className="whitespace-nowrap text-xs tabular-nums text-amber-400">
          {behind}
        </span>
      )}
    </div>
  )
}
