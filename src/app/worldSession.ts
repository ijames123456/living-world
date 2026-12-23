import { useEffect, useRef, useState } from 'react'
import { createWorld } from '../simulation/engine/createWorld'
import type { WorldState } from '../simulation/engine/types'
import { useMessages } from '../ui/i18n'
import type { Messages } from '../ui/i18n/messages'
import { DEFAULT_OPTIONS, toSimConfig } from './newGameOptions'
import { createSaver, exportWorld, indexedDbStore, loadWorld, migrateLegacySave } from './saveGame'
import { SimulationStore } from './store'
import { loadOrCreateWorldId, newWorldId, WORLD_ID_RECORD } from './worldLog'

const AUTOSAVE_MS = 5000
const REVOKE_DELAY_MS = 10_000

const seedParam = new URLSearchParams(window.location.search).get('seed')

/**
 * `?seed=123` in the URL picks a new world and turns autosave off, so a test
 * world never overwrites the saved one. The Save button still works.
 */
export const autosaveEnabled = seedParam === null

const db = indexedDbStore()
const saver = createSaver(db)

/**
 * `?seed=` makes a New Game world with the default options from that seed; without it, the saved world loads.
 *
 * @returns The world to play, or null when nothing is saved yet.
 */
async function bootWorld() {
  if (seedParam !== null) {
    const seed = Number(seedParam)
    // Same rules as New Game (no starting shelter, D-063), with the default options.
    return createWorld({ seed: Number.isSafeInteger(seed) ? seed : 1, sim: toSimConfig(DEFAULT_OPTIONS) })
  }
  await migrateLegacySave(window.localStorage, db)
  return loadWorld(db)
}

/**
 * The store that owns the saved world. A replaced game's autosave handlers can fire before React
 * tears them down; they check this and skip, so the old world never overwrites the new one.
 */
let activeStore: SimulationStore | null = null

/**
 * Boots the saved or seeded world once and holds the app-level state.
 *
 * @returns The current store, world id, boot flag and dialog flag, with their setters.
 */
export function useAppState() {
  const [store, setStore] = useState<SimulationStore | null>(null)
  const [worldId, setWorldId] = useState<string | null>(null)
  const [booted, setBooted] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)

  useEffect(() => {
    let alive = true
    void bootWorld().then(async (world) => {
      // A `?seed=` world is a test world: it gets a fresh id and never touches the saved one.
      const id = world && autosaveEnabled ? await loadOrCreateWorldId(db) : newWorldId()
      if (!alive) return
      if (world) {
        activeStore = new SimulationStore(world)
        setStore(activeStore)
        setWorldId(id)
      } else setDialogOpen(true)
      setBooted(true)
    })
    return () => {
      alive = false
    }
  }, [])

  return { store, setStore, worldId, setWorldId, booted, dialogOpen, setDialogOpen }
}

/**
 * Makes a world the active one: new store, new id, and saves it when autosave is on.
 *
 * @param world - The world to play from now on.
 * @returns The store that owns the world and its new id.
 */
export function installWorld(world: WorldState): { store: SimulationStore; id: string } {
  const store = new SimulationStore(world)
  activeStore = store
  const id = newWorldId()
  if (autosaveEnabled) {
    void saver.save(world)
    void db.put(WORLD_ID_RECORD, id).catch(() => undefined)
  }
  return { store, id }
}

type SaveNote = 'saved' | 'failed' | 'badFile'

/**
 * Downloads the world as a gzip file through a temporary link.
 *
 * @param world - The world to export.
 * @returns A promise that settles once the download link was clicked.
 */
async function downloadWorld(world: WorldState): Promise<void> {
  const blob = await exportWorld(world)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `living-world-seed${world.seed}-tick${world.tick}.json.gz`
  link.click()
  // Some browsers read the blob after click() returns; revoke it later.
  window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}

/**
 * Asks the player to confirm that an import replaces the current world.
 *
 * @param m - The language to ask in.
 * @returns True when the player agrees.
 */
function confirmImport(m: Messages): boolean {
  const warning = autosaveEnabled ? m.app.importWarning.replacesSave : m.app.importWarning.replacesWorld
  return window.confirm(warning)
}

/**
 * A note that clears itself after two seconds; a newer note restarts the time.
 *
 * @returns The current note and the function that shows one.
 */
function useFlashNote(): [SaveNote | null, (note: SaveNote) => void] {
  const [note, setNote] = useState<SaveNote | null>(null)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  /**
   * Shows a note and restarts its timer.
   *
   * @param next - The note to show.
   */
  const flash = (next: SaveNote) => {
    window.clearTimeout(timer.current)
    setNote(next)
    timer.current = window.setTimeout(() => setNote(null), 2000)
  }
  return [note, flash]
}

/**
 * The Save, Export and Import actions of the menu, with the note that flashes after each.
 *
 * @param store - The store whose world is saved or exported.
 * @param onImport - Replaces the world with a file; resolves false when the file is unusable.
 * @returns The Save and Import button labels and the three actions; the import resolves true when it replaced the world.
 */
export function useSaveControls(store: SimulationStore, onImport: (file: Blob) => Promise<boolean>) {
  const [saveNote, flash] = useFlashNote()
  const m = useMessages()
  /** Saves the current world and flashes whether it worked. */
  const manualSave = () => {
    if (activeStore !== store) return
    saver
      .save(store.world)
      .then((ok) => flash(ok ? 'saved' : 'failed'))
      .catch(() => {
        flash('failed')
      })
  }
  /** Downloads the world as a file and flashes a note if that fails. */
  const exportFile = () => {
    downloadWorld(store.world).catch(() => {
      flash('failed')
    })
  }
  /**
   * Replaces the world with the chosen file after the player confirms.
   *
   * @param file - The chosen file, if any.
   * @returns True when the world was replaced.
   */
  const importFile = async (file: File | undefined) => {
    if (!file || !confirmImport(m)) return false
    const replaced = await onImport(file)
    if (!replaced) flash('badFile')
    return replaced
  }
  return {
    saveLabel: m.app.save[saveNote ?? 'idle'],
    loadLabel: saveNote === 'badFile' ? m.app.badFile : m.app.import,
    manualSave,
    exportFile,
    importFile,
  }
}

/**
 * Saves the world on a timer and when the page hides, unless autosave is off or the store was replaced.
 *
 * @param store - The store whose world is saved.
 */
export function useAutosave(store: SimulationStore): void {
  useEffect(() => {
    if (!autosaveEnabled) return
    /** Saves the world, unless the store has been replaced. */
    const save = () => {
      if (activeStore === store) void saver.save(store.world)
    }
    /** Saves when the page becomes hidden. */
    const onHide = () => {
      if (document.visibilityState === 'hidden') save()
    }
    const timer = window.setInterval(save, AUTOSAVE_MS)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
    }
  }, [store])
}
