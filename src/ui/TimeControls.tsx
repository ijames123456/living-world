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

export function TimeControls({ tick, paused, speed, effectiveSpeed, onPause, onSpeed }: Props) {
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
      <div role="group" aria-label="ความเร็วเวลา" className="flex flex-wrap gap-1">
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
      </div>
      {behind !== null && (
        <span role="status" className="whitespace-nowrap text-xs tabular-nums text-amber-400">
          {behind}
        </span>
      )}
    </div>
  )
}
