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
    <div className="controls">
      <strong>{formatTime(tick)}</strong>
      <button onClick={() => onPause(!paused)}>{paused ? 'เล่นต่อ' : 'หยุดชั่วคราว'}</button>
      {SPEEDS.map((value) => (
        <button key={value} aria-pressed={speed === value} onClick={() => onSpeed(value)}>
          {value}×
        </button>
      ))}
    </div>
  )
}
