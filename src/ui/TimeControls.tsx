import { Clock, Pause, Play } from 'lucide-react'
import { SPEEDS, type Speed } from '../app/store'
import { formatTime } from './time'

interface Props {
  tick: number
  paused: boolean
  speed: Speed
  onPause: (paused: boolean) => void
  onSpeed: (speed: Speed) => void
}

export function TimeControls({ tick, paused, speed, onPause, onSpeed }: Props) {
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
    </div>
  )
}
