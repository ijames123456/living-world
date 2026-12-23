/** Class strings shared by the panels and the bars, so every control looks and focuses alike. */

/** Size, pointer, focus ring and disabled state of every button, without colour or corners. */
export const CONTROL = 'min-h-11 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40'

/** The filled button. */
export const BUTTON = `${CONTROL} bg-button text-xs`

/** A button that turns gold while pressed. */
export const TOGGLE = `${BUTTON} aria-pressed:bg-accent aria-pressed:text-accent-ink aria-pressed:font-semibold aria-[pressed=false]:hover:bg-button-hover`

/** A square icon button. */
export const ICON_BUTTON = `${BUTTON} flex w-11 shrink-0 items-center justify-center rounded-md enabled:hover:bg-button-hover`

/** The floating surface of a bar. */
export const SURFACE = 'pixel-frame bg-panel'

/** A block of rows under a divider line. */
export const GROUP = 'mt-3 space-y-1 border-t border-line pt-3'
