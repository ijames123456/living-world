import { ZoomIn, ZoomOut } from 'lucide-react'
import { ZOOM_MAX, ZOOM_MIN } from '../app/store'
import { ICON_BUTTON } from './styles'

interface Props {
  zoom: number
  onZoomIn: () => void
  onZoomOut: () => void
}

/**
 * The zoom out and zoom in buttons with the current level; each is off at its limit.
 *
 * @param props - The zoom level and the two handlers.
 * @returns The zoom controls.
 */
export function ZoomControls({ zoom, onZoomIn, onZoomOut }: Readonly<Props>) {
  return (
    <fieldset aria-label="ระดับซูม" className="m-0 flex min-w-0 items-center gap-0.5 border-0 p-0 md:gap-1">
      <button type="button" title="ซูมออก" aria-label="ซูมออก" disabled={zoom <= ZOOM_MIN} onClick={onZoomOut} className={ICON_BUTTON}>
        <ZoomOut size={16} aria-hidden />
      </button>
      <span className="w-5 text-center text-xs tabular-nums md:w-6">{zoom}×</span>
      <button type="button" title="ซูมเข้า" aria-label="ซูมเข้า" disabled={zoom >= ZOOM_MAX} onClick={onZoomIn} className={ICON_BUTTON}>
        <ZoomIn size={16} aria-hidden />
      </button>
    </fieldset>
  )
}
