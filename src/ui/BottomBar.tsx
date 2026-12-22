import type { Speed } from '../app/store'
import { SURFACE } from './styles'
import { TimeControls } from './TimeControls'
import { ZoomControls } from './ZoomControls'

interface Props {
  tick: number
  paused: boolean
  speed: Speed
  effectiveSpeed: number | null
  zoom: number
  onPause: (paused: boolean) => void
  onSpeed: (speed: Speed) => void
  onZoomIn: () => void
  onZoomOut: () => void
}

/**
 * The time and zoom controls at the bottom centre: one row on wide screens, speeds above on narrow ones.
 *
 * @param props - The clock state, the zoom level and their handlers.
 * @returns The bar.
 */
export function BottomBar({ zoom, onZoomIn, onZoomOut, ...time }: Readonly<Props>) {
  return (
    <div
      className={`${SURFACE} pointer-events-auto grid w-full shrink-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1 px-2 py-1 md:w-auto md:grid-cols-[auto_auto_auto_auto] md:gap-2 md:self-center`}
    >
      <TimeControls {...time} />
      <div className="col-start-3 row-start-2 md:col-start-4 md:row-start-1">
        <ZoomControls zoom={zoom} onZoomIn={onZoomIn} onZoomOut={onZoomOut} />
      </div>
    </div>
  )
}
