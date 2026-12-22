import { ZoomIn, ZoomOut } from 'lucide-react'
import { ZOOM_MAX, ZOOM_MIN } from '../app/store'

interface Props {
  zoom: number
  onZoomIn: () => void
  onZoomOut: () => void
}

const BUTTON = 'cursor-pointer rounded-md bg-slate-700 p-1.5 hover:bg-slate-600 disabled:cursor-default disabled:opacity-40'

/**
 * The zoom out and zoom in buttons with the current level; each is off at its limit.
 *
 * @param props - The zoom level and the two handlers.
 * @returns The zoom controls.
 */
export function ZoomControls({ zoom, onZoomIn, onZoomOut }: Readonly<Props>) {
  return (
    <fieldset aria-label="ระดับซูม" className="m-0 flex min-w-0 items-center gap-1 border-0 p-0">
      <button type="button" title="ซูมออก" aria-label="ซูมออก" disabled={zoom <= ZOOM_MIN} onClick={onZoomOut} className={BUTTON}>
        <ZoomOut size={16} aria-hidden />
      </button>
      <span className="w-6 text-center text-xs tabular-nums">{zoom}×</span>
      <button type="button" title="ซูมเข้า" aria-label="ซูมเข้า" disabled={zoom >= ZOOM_MAX} onClick={onZoomIn} className={BUTTON}>
        <ZoomIn size={16} aria-hidden />
      </button>
    </fieldset>
  )
}
