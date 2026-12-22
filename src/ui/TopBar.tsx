import { Menu } from 'lucide-react'
import type { RefObject } from 'react'
import { useMessages } from './i18n'
import { ICON_BUTTON, SURFACE } from './styles'

interface Props {
  seed: number
  autosave: boolean
  menuOpen: boolean
  /** The menu button, so focus can return to it. */
  menuButton: RefObject<HTMLButtonElement | null>
  onOpenMenu: () => void
}

/**
 * The top left bar: the menu button, the title, the seed and the autosave warning.
 *
 * @param props - The seed, whether autosave is on, and the menu state, ref and opener.
 * @returns The header.
 */
export function TopBar({ seed, autosave, menuOpen, menuButton, onOpenMenu }: Readonly<Props>) {
  const m = useMessages()
  return (
    <header
      className={`${SURFACE} pointer-events-auto flex max-w-full shrink-0 flex-wrap items-center gap-x-3 gap-y-1 self-start py-1 pr-3 pl-1`}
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
      <h1 className="m-0 text-base font-semibold whitespace-nowrap">Living World</h1>
      <span className="text-sm whitespace-nowrap text-slate-400">Seed: {seed}</span>
      {!autosave && <span className="text-xs whitespace-nowrap text-amber-300">{m.menu.noAutosave}</span>}
    </header>
  )
}
