import { createWorld } from '../simulation/engine/createWorld'
import type { WorldState } from '../simulation/engine/types'
import { useMessages } from '../ui/i18n'
import { Game } from './Game'
import { NewGameDialog } from './NewGameDialog'
import { toSimConfig, type NewGameOptions } from './newGameOptions'
import { importWorld } from './saveGame'
import { useDevWorldLog } from './useDevWorldLog'
import { installWorld, useAppState } from './worldSession'

/**
 * The application root: boots the world, shows the game and the New Game dialog.
 *
 * @returns The app tree.
 */
export function App() {
  const { store, setStore, worldId, setWorldId, booted, dialogOpen, setDialogOpen } = useAppState()
  useDevWorldLog(store, worldId)
  const m = useMessages()

  /** Installs a world as the active one and closes the New Game dialog.
   * @param world - The world to play. */
  const replaceWorld = (world: WorldState) => {
    const next = installWorld(world)
    setStore(next.store)
    setWorldId(next.id)
    setDialogOpen(false)
  }

  /** Replaces the world with the one in a file.
   * @param file - The exported save file.
   * @returns True when the file could be used. */
  const importFile = async (file: Blob) => {
    const world = await importWorld(file)
    if (world) replaceWorld(world)
    return world !== null
  }

  return (
    <div className="relative h-full w-full bg-slate-950">
      {store && (
        <Game store={store} newGameOpen={dialogOpen} onNewGame={() => setDialogOpen(true)} onImport={importFile} />
      )}
      {!booted && <p className="absolute inset-0 m-0 flex items-center justify-center text-slate-400">{m.app.loading}</p>}
      {dialogOpen && (
        <NewGameDialog
          replacesWorld={store !== null}
          onCancel={store ? () => setDialogOpen(false) : null}
          onStart={(options: NewGameOptions) => replaceWorld(createWorld({ seed: options.seed, sim: toSimConfig(options) }))}
        />
      )}
    </div>
  )
}
