import { Pause, Play } from 'lucide-react'
import { SPEEDS, type Speed } from '../app/store'
import { CONTROL, ICON_BUTTON, TOGGLE } from './styles'
import { useMessages } from './i18n'

interface Props {
  paused: boolean
  speed: Speed
  onPause: (paused: boolean) => void
  onSpeed: (speed: Speed) => void
}

/**
 * The pause button and the speed choice, as cells of the bottom bar's grid.
 *
 * @param props - The pause state, the chosen speed and the change handlers.
 * @returns The cells: pause, then the speed dropdown and buttons, one of which is shown.
 */
export function TimeControls({ paused, speed, onPause, onSpeed }: Readonly<Props>) {
  const m = useMessages()
  const pauseLabel = paused ? m.controls.resume : m.controls.pause
  return (
    <>
      <button
        type="button"
        title={pauseLabel}
        aria-label={pauseLabel}
        onClick={() => onPause(!paused)}
        className={`${ICON_BUTTON} col-start-1`}
      >
        {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
      </button>
      <SpeedSelect speed={speed} onSpeed={onSpeed} />
      <SpeedPicker speed={speed} onSpeed={onSpeed} />
    </>
  )
}

/**
 * The speeds as a native dropdown, on narrow screens.
 *
 * @param props - The chosen speed and the change handler.
 * @returns The select.
 */
function SpeedSelect({ speed, onSpeed }: Readonly<Pick<Props, 'speed' | 'onSpeed'>>) {
  const m = useMessages()
  return (
    <select
      aria-label={m.controls.speed}
      value={speed}
      onChange={(event) => onSpeed(Number(event.target.value) as Speed)}
      className={`${CONTROL} col-start-2 row-start-1 min-w-20 justify-self-center rounded-md bg-button px-2 text-base tabular-nums md:hidden`}
    >
      {SPEEDS.map((value) => (
        <option key={value} value={value}>
          {value}×
        </option>
      ))}
    </select>
  )
}

/**
 * The speed buttons as one segmented strip, from 768px up.
 *
 * @param props - The chosen speed and the change handler.
 * @returns The fieldset.
 */
function SpeedPicker({ speed, onSpeed }: Readonly<Pick<Props, 'speed' | 'onSpeed'>>) {
  const m = useMessages()
  return (
    <fieldset
      aria-label={m.controls.speed}
      className="col-start-2 row-start-1 m-0 flex min-w-0 gap-0.5 border-0 p-0 max-md:hidden"
    >
      {SPEEDS.map((value) => (
        <button
          type="button"
          key={value}
          aria-pressed={speed === value}
          onClick={() => onSpeed(value)}
          className={`${TOGGLE} min-w-0 flex-1 rounded-xs px-0 tabular-nums first:rounded-l-md last:rounded-r-md md:min-w-11 md:flex-none`}
        >
          {value}×
        </button>
      ))}
    </fieldset>
  )
}
