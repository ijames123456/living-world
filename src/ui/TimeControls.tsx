import { SPEEDS, type Speed } from '../app/store'

interface Props {
  tick: number
  paused: boolean
  speed: Speed
  onPause: (paused: boolean) => void
  onSpeed: (speed: Speed) => void
}

/** One tick is one simulated minute. */
function formatTime(tick: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const day = Math.floor(tick / 1440) + 1
  return `วันที่ ${day} ${pad(Math.floor(tick / 60) % 24)}:${pad(tick % 60)}`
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
