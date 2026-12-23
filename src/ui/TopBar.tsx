import { Menu } from 'lucide-react'
import type { RefObject } from 'react'
import { useMessages } from './i18n'
import { ICON_BUTTON, SURFACE } from './styles'
import { formatEffectiveSpeed } from './time'
import { WorldClock } from './WorldClock'
import type { Speed } from '../app/store'

interface Props {
  tick: number
  speed: Speed
  effectiveSpeed: number | null
  population: number
  autosave: boolean
  menuOpen: boolean
  /** The menu button, so focus can return to it. */
  menuButton: RefObject<HTMLButtonElement | null>
  onOpenMenu: () => void
}

/**
 * The top left bar: the menu button, the title, the world clock, the population and the autosave
 * warning. Below the wide breakpoint it spans the screen and the title is for screen readers only.
 *
 * @param props - The clock state, the population, whether autosave is on, and the menu state, ref and opener.
 * @returns The header.
 */
export function TopBar({ autosave, menuOpen, menuButton, onOpenMenu, ...world }: Readonly<Props>) {
  const m = useMessages()
  return (
    <header
      className={`${SURFACE} pointer-events-auto flex max-w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-1 self-start py-1 pr-3 pl-1 max-wide:self-stretch`}
    >
      <button
        ref={menuButton}
        type="button"
        title={m.menu.openWithKey}
        aria-label={m.menu.open}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onClick={onOpenMenu}
        className={ICON_BUTTON}
      >
        <Menu size={20} aria-hidden />
      </button>
      <h1 className="m-0 text-base font-semibold tracking-wide whitespace-nowrap uppercase max-wide:sr-only">Living World</h1>
      <WorldClock tick={world.tick} behind={formatEffectiveSpeed(world.speed, world.effectiveSpeed, m)} />
      <span className="text-sm whitespace-nowrap text-muted">
        {m.world.population} <b className="text-fg tabular-nums">{world.population}</b>
      </span>
      {!autosave && <span className="text-xs whitespace-nowrap text-orange-300">{m.menu.noAutosave}</span>}
    </header>
  )
}
