import { ZoomIn, ZoomOut } from 'lucide-react'
import { ZOOM_MAX, ZOOM_MIN } from '../app/store'
import { useMessages } from './i18n'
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
  const m = useMessages()
  return (
    <fieldset aria-label={m.controls.zoom} className="m-0 flex min-w-0 items-center gap-0.5 border-0 p-0 md:gap-1">
      <button type="button" title={m.controls.zoomOut} aria-label={m.controls.zoomOut} disabled={zoom <= ZOOM_MIN} onClick={onZoomOut} className={ICON_BUTTON}>
        <ZoomOut size={16} aria-hidden />
      </button>
      <span className="w-5 text-center text-xs tabular-nums md:w-6">{zoom}×</span>
      <button type="button" title={m.controls.zoomIn} aria-label={m.controls.zoomIn} disabled={zoom >= ZOOM_MAX} onClick={onZoomIn} className={ICON_BUTTON}>
        <ZoomIn size={16} aria-hidden />
      </button>
    </fieldset>
  )
}
