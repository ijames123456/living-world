import { GameMenu } from '../ui/GameMenu'
import type { useSaveControls } from './worldSession'

interface MenuProps {
  seed: number
  save: ReturnType<typeof useSaveControls>
  onClose: () => void
  onNewGame: () => void
}

/**
 * The menu wired to the save actions. It closes itself after a successful import and before a new game.
 *
 * @param props - The world seed, the save controls, the close handler and the New Game handler.
 * @returns The menu dialog.
 */
export function ConnectedMenu({ seed, save, onClose, onNewGame }: Readonly<MenuProps>) {
  /**
   * Imports the file and closes the menu when it replaced the world.
   *
   * @param file - The chosen file, if any.
   */
  const importAndClose = (file: File | undefined) => {
    save
      .importFile(file)
      .then((replaced) => {
        if (replaced) onClose()
      })
      .catch((error: unknown) => console.error('Import failed', error))
  }
  return (
    <GameMenu
      seed={seed}
      saveLabel={save.saveLabel}
      loadLabel={save.loadLabel}
      onClose={onClose}
      onSave={save.manualSave}
      onExport={save.exportFile}
      onFile={importAndClose}
      onNewGame={() => {
        onClose()
        onNewGame()
      }}
    />
  )
}
