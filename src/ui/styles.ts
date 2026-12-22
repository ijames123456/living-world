/** Class strings shared by the panels and the bars, so every control looks and focuses alike. */

/** Size, pointer, focus ring and disabled state of every button, without colour or corners. */
export const CONTROL = 'min-h-11 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400 disabled:cursor-not-allowed disabled:opacity-40'

/** The filled button. */
export const BUTTON = `${CONTROL} bg-slate-700 text-xs`

/** A button that stays emerald while pressed. */
export const TOGGLE = `${BUTTON} aria-pressed:bg-emerald-700 aria-pressed:font-semibold aria-[pressed=false]:hover:bg-slate-600`

/** A square icon button. */
export const ICON_BUTTON = `${BUTTON} flex w-11 shrink-0 items-center justify-center rounded-md enabled:hover:bg-slate-600`

/** The floating surface of a bar. */
export const SURFACE = 'rounded-lg border border-slate-700 bg-slate-900/90 shadow-lg backdrop-blur'

/** A block of rows under a divider line. */
export const GROUP = 'mt-3 space-y-1 border-t border-slate-700 pt-3'
