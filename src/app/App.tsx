import * as Phaser from 'phaser'
import { Activity, ScrollText, User, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'
import type { WorldState } from '../simulation/engine/types'
import { BottomBar } from '../ui/BottomBar'
import { CreatorPanel } from '../ui/CreatorPanel'
import { EventLog } from '../ui/EventLog'
import { GameMenu } from '../ui/GameMenu'
import { EVENT_GROUPS, toggleGroup, type EventGroup } from '../ui/eventGroups'
import { HumanInspector, type TabId } from '../ui/HumanInspector'
import { useMessages } from '../ui/i18n'
import type { Messages } from '../ui/i18n/messages'
import { SideRail, type RailItem } from '../ui/SideRail'
import { TopBar } from '../ui/TopBar'
import { WorldStatus } from '../ui/WorldStatus'
import { NewGameDialog } from './NewGameDialog'
import { DEFAULT_OPTIONS, toSimConfig, type NewGameOptions } from './newGameOptions'
import { createSaver, exportWorld, importWorld, indexedDbStore, loadWorld, migrateLegacySave } from './saveGame'
import { SimulationStore, useSimulation, type Snapshot } from './store'
import { useGameMenu } from './useGameMenu'
import { createWorldLog, loadOrCreateWorldId, newWorldId, postToDevServer, WORLD_ID_RECORD } from './worldLog'

const AUTOSAVE_MS = 5000
const WORLD_LOG_FLUSH_MS = 2000
const REVOKE_DELAY_MS = 10_000

const seedParam = new URLSearchParams(window.location.search).get('seed')

/**
 * `?seed=123` in the URL picks a new world and turns autosave off, so a test
 * world never overwrites the saved one. The Save button still works.
 */
const autosaveEnabled = seedParam === null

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
function useAppState() {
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
 * Dev only: copies every event of this world to `.logs/worlds/<id>.jsonl` (T-033).
 *
 * @param store - The running store, or null before boot.
 * @param worldId - The id of the world being logged, or null before boot.
 */
function useDevWorldLog(store: SimulationStore | null, worldId: string | null): void {
  useEffect(() => {
    if (!import.meta.env.DEV || !store || !worldId) return
    const log = createWorldLog(worldId, store.world, postToDevServer)
    const removeSink = store.addEventSink(log.record)
    const timer = window.setInterval(log.flush, WORLD_LOG_FLUSH_MS)
    window.addEventListener('pagehide', log.flush)
    return () => {
      removeSink()
      window.clearInterval(timer)
      window.removeEventListener('pagehide', log.flush)
      log.flush()
    }
  }, [store, worldId])
}

/**
 * Makes a world the active one: new store, new id, and saves it when autosave is on.
 *
 * @param world - The world to play from now on.
 * @returns The store that owns the world and its new id.
 */
function installWorld(world: WorldState): { store: SimulationStore; id: string } {
  const store = new SimulationStore(world)
  activeStore = store
  const id = newWorldId()
  if (autosaveEnabled) {
    void saver.save(world)
    void db.put(WORLD_ID_RECORD, id).catch(() => undefined)
  }
  return { store, id }
}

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

/** The rail id of the Creator panel, the only one under which a tool stays armed. */
const CREATOR_PANEL = 'creator'

type SaveNote = 'saved' | 'failed' | 'badFile'

interface GameProps {
  store: SimulationStore
  newGameOpen: boolean
  onNewGame: () => void
  onImport: (file: Blob) => Promise<boolean>
}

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
function useSaveControls(store: SimulationStore, onImport: (file: Blob) => Promise<boolean>) {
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
 * Starts the store's clock while the game is shown.
 *
 * @param store - The store to run.
 */
function useStoreClock(store: SimulationStore): void {
  useEffect(() => store.start(), [store])
}

/**
 * Saves the world on a timer and when the page hides, unless autosave is off or the store was replaced.
 *
 * @param store - The store whose world is saved.
 */
function useAutosave(store: SimulationStore): void {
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

/**
 * Runs the Phaser game inside a container for as long as the store lives.
 *
 * @param store - The store the world scene reads.
 * @param container - The element Phaser draws into.
 */
function usePhaserGame(store: SimulationStore, container: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container.current,
      // The canvas fills its container; the scene pans over the map (D-041).
      scale: { mode: Phaser.Scale.RESIZE },
      pixelArt: true,
      scene: new WorldScene(store),
    })
    return () => game.destroy(true)
  }, [store, container])
}

/**
 * Which side rail panel is open. Only the open Creator panel arms a tool: closed or switched
 * away, clicks select again (D-078).
 *
 * @param store - The store whose tool is reset when another panel opens.
 * @returns The open panel id and the function that opens one.
 */
function useRailPanel(store: SimulationStore) {
  const [openPanel, setOpenPanel] = useState<string | null>(null)
  /**
   * Opens a rail panel and, unless it is the Creator panel, goes back to the select tool.
   *
   * @param id - The panel to open, or null to close.
   */
  const openRailPanel = (id: string | null) => {
    if (id !== CREATOR_PANEL) store.setTool('select')
    setOpenPanel(id)
  }
  return { openPanel, openRailPanel }
}

/**
 * The bottom bar wired to the store.
 *
 * @param props - The store and its snapshot.
 * @returns The bar.
 */
function BottomControls({ store, snapshot }: Readonly<{ store: SimulationStore; snapshot: Snapshot }>) {
  return (
    <BottomBar
      tick={snapshot.tick}
      paused={snapshot.paused}
      speed={snapshot.speed}
      effectiveSpeed={snapshot.effectiveSpeed}
      zoom={snapshot.zoom}
      onPause={store.setPaused}
      onSpeed={store.setSpeed}
      onZoomIn={store.zoomIn}
      onZoomOut={store.zoomOut}
    />
  )
}

/**
 * The side rail item with the human inspector.
 *
 * @param store - The store whose actions the inspector calls.
 * @param snapshot - The current snapshot.
 * @param tab - The open inspector tab.
 * @param onTab - Changes the inspector tab.
 * @param m - The language of the title.
 * @returns The rail item.
 */
function inspectorItem(store: SimulationStore, snapshot: Snapshot, tab: TabId, onTab: (tab: TabId) => void, m: Messages): RailItem {
  return {
    id: 'inspector',
    title: m.app.panel.inspector,
    icon: User,
    content: (
      <HumanInspector
        humans={snapshot.humans}
        records={snapshot.records}
        hpMax={snapshot.hpMax}
        alarmTicks={snapshot.alarmTicks}
        names={snapshot.names}
        selectedId={snapshot.selectedHumanId}
        tick={snapshot.tick}
        onSelect={store.selectHuman}
        following={snapshot.following}
        onFollow={store.setFollowing}
        tab={tab}
        onTab={onTab}
      />
    ),
  }
}

/**
 * The side rail item with the Creator panel.
 *
 * @param store - The store whose actions the panel calls.
 * @param snapshot - The current snapshot.
 * @param m - The language of the title.
 * @returns The rail item.
 */
function creatorItem(store: SimulationStore, snapshot: Snapshot, m: Messages): RailItem {
  return {
    id: CREATOR_PANEL,
    title: m.app.panel.creator,
    icon: WandSparkles,
    content: (
      <CreatorPanel
        tool={snapshot.tool}
        onTool={store.setTool}
        newcomer={snapshot.newcomer}
        onNewcomer={store.setNewcomer}
        population={Object.keys(snapshot.records).length > 0}
        problem={snapshot.tileProblem}
        human={snapshot.humans.find((human) => human.id === snapshot.selectedHumanId)}
        bush={snapshot.bush}
        onIssue={store.issue}
      />
    ),
  }
}

/**
 * All side rail items in display order.
 *
 * @param store - The store the panels call.
 * @param snapshot - The current snapshot.
 * @param tab - The open inspector tab.
 * @param onTab - Changes the inspector tab.
 * @param log - The Event Log filter, kept here so it survives the panel closing.
 * @param m - The language of the titles.
 * @returns The inspector, Creator, world status and event log items.
 */
function railItems(
  store: SimulationStore,
  snapshot: Snapshot,
  tab: TabId,
  onTab: (tab: TabId) => void,
  log: { active: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void },
  m: Messages,
): RailItem[] {
  return [
    inspectorItem(store, snapshot, tab, onTab, m),
    creatorItem(store, snapshot, m),
    {
      id: 'status',
      title: m.app.panel.status,
      icon: Activity,
      content: (
        <WorldStatus
          tick={snapshot.tick}
          status={snapshot.worldStatus}
          names={snapshot.names}
          onFocusShelter={store.focusShelter}
        />
      ),
    },
    {
      id: 'log',
      title: m.app.panel.log,
      icon: ScrollText,
      content: (
        <EventLog
          events={snapshot.events}
          names={snapshot.names}
          selectedId={snapshot.selectedHumanId}
          active={log.active}
          onToggle={log.onToggle}
        />
      ),
    },
  ]
}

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
function ConnectedMenu({ save, onClose, onNewGame }: Readonly<MenuProps>) {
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

/**
 * The notice over the map when nobody is left. It comes before the bars, so an open panel covers it.
 *
 * @returns The notice.
 */
function ExtinctNotice() {
  const m = useMessages()
  return (
    <output className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto block w-fit max-w-[calc(100%-1.5rem)] rounded-lg border border-rose-500 bg-slate-900/95 px-6 py-4 text-center text-lg font-semibold text-rose-300 shadow-lg">
      {m.app.extinct}
    </output>
  )
}

/**
 * The running game: Phaser canvas, top bar, side rail, bottom bar and menu over one store.
 *
 * @param props - The store, whether New Game is open, the New Game handler and the import handler.
 * @returns The game screen.
 */
function Game({ store, newGameOpen, onNewGame, onImport }: Readonly<GameProps>) {
  const container = useRef<HTMLDivElement>(null)
  const snapshot = useSimulation(store)
  const m = useMessages()
  const [inspectorTab, setInspectorTab] = useState<TabId>('needs')
  const { openPanel, openRailPanel } = useRailPanel(store)
  const [logGroups, setLogGroups] = useState<ReadonlySet<EventGroup>>(() => new Set(EVENT_GROUPS))
  const log = { active: logGroups,
    /** Turns one Event Log group on or off.
     * @param group - The group to toggle. */
    onToggle: (group: EventGroup) => setLogGroups((groups) => toggleGroup(groups, group)) }
  const save = useSaveControls(store, onImport)
  const menu = useGameMenu(store, newGameOpen)
  useStoreClock(store)
  useAutosave(store)
  usePhaserGame(store, container)

  return (
    <main inert={newGameOpen} className="relative h-full w-full overflow-hidden font-sans text-slate-100">
      <div ref={container} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {snapshot.worldStatus.extinct && <ExtinctNotice />}
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3">
        <TopBar seed={snapshot.seed} autosave={autosaveEnabled} menuOpen={menu.open} menuButton={menu.button} onOpenMenu={() => menu.setOpen(true)} />
        <div className="flex min-h-0 flex-1 justify-end">
          <SideRail items={railItems(store, snapshot, inspectorTab, setInspectorTab, log, m)} openId={openPanel} onOpen={openRailPanel} />
        </div>
        <BottomControls store={store} snapshot={snapshot} />
      </div>
      {menu.open && <ConnectedMenu save={save} onClose={() => menu.setOpen(false)} onNewGame={onNewGame} />}
    </main>
  )
}
