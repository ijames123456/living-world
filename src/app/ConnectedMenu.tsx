import { GameMenu } from '../ui/GameMenu'
import type { useSaveControls } from './worldSession'

interface MenuProps {
  save: ReturnType<typeof useSaveControls>
  onClose: () => void
  onNewGame: () => void
}

/**
 * The menu wired to the save actions. It closes itself after a successful import and before a new game.
 *
 * @param props - The save controls, the close handler and the New Game handler.
 * @returns The menu dialog.
 */
export function ConnectedMenu({ save, onClose, onNewGame }: Readonly<MenuProps>) {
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
