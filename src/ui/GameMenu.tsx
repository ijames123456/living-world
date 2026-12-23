import { Download, Globe, Save, Upload, X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useMessages } from './i18n'
import { LanguageSwitch } from './LanguageSwitch'
import { CONTROL, ICON_BUTTON } from './styles'

interface Props {
  seed: number
  saveLabel: string
  loadLabel: string
  onClose: () => void
  onSave: () => void
  onExport: () => void
  onFile: (file: File | undefined) => void
  onNewGame: () => void
}

/**
 * One full width action of the menu.
 *
 * @param props - The click handler and the icon with its label.
 * @returns The button.
 */
function MenuButton({ onClick, children }: Readonly<{ onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${CONTROL} flex w-full shrink-0 items-center gap-2 rounded-md bg-button px-3 text-sm hover:bg-button-hover`}
    >
      {children}
    </button>
  )
}

/**
 * The import action: a real button that opens the hidden file input, which takes a `.gz` save.
 *
 * @param props - The label and the handler that gets the chosen file.
 * @returns The button and its input.
 */
function ImportButton({ label, onFile }: Readonly<{ label: string; onFile: Props['onFile'] }>) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <MenuButton onClick={() => input.current?.click()}>
        <Upload size={16} aria-hidden />
        {label}
      </MenuButton>
      <input
        ref={input}
        type="file"
        accept=".gz,application/gzip"
        className="hidden"
        onChange={(event) => {
          onFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
    </>
  )
}

/**
 * The title row of the menu with its close button, the first thing to get focus.
 *
 * @param props - The id of the title and the close handler.
 * @returns The header and the pause note.
 */
function MenuHeader({ titleId, onClose }: Readonly<{ titleId: string; onClose: () => void }>) {
  const m = useMessages()
  return (
    <>
      <header className="flex items-center justify-between">
        <h2 id={titleId} className="m-0 text-sm font-semibold">
          {m.menu.title}
        </h2>
        <button type="button" title={m.menu.close} aria-label={m.menu.close} onClick={onClose} className={ICON_BUTTON}>
          <X size={18} aria-hidden />
        </button>
      </header>
      <p className="m-0 text-sm text-muted">{m.menu.paused}</p>
    </>
  )
}

/**
 * The modal menu with save, export, import and new game. Mount it to open it, unmount it to close it.
 *
 * @param props - The world seed, the labels that report save and import results, and the action handlers.
 * @returns The dialog.
 */
export function GameMenu({ seed, saveLabel, loadLabel, onClose, onSave, onExport, onFile, onNewGame }: Readonly<Props>) {
  const m = useMessages()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    // No close() on cleanup: its close event would reach a menu that is still open.
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="pointer-events-auto fixed inset-0 m-auto h-fit max-h-[calc(100%-1.5rem)] w-70 max-w-[calc(100%-1.5rem)] flex-col gap-1 overflow-y-auto pixel-frame bg-panel px-3 pt-2 pb-3 text-fg backdrop:bg-track/70 open:flex"
    >
      <MenuHeader titleId={titleId} onClose={onClose} />
      <MenuButton onClick={onSave}>
        <Save size={16} aria-hidden />
        {saveLabel}
      </MenuButton>
      <MenuButton onClick={onExport}>
        <Download size={16} aria-hidden />
        {m.menu.export}
      </MenuButton>
      <ImportButton label={loadLabel} onFile={onFile} />
      <MenuButton onClick={onNewGame}>
        <Globe size={16} aria-hidden />
        {m.menu.newWorld}
      </MenuButton>
      <LanguageSwitch />
      <p className="m-0 mt-1 text-sm text-muted">Seed: {seed}</p>
    </dialog>
  )
}
