import * as Phaser from 'phaser'
import { Activity, ScrollText, User, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'
import type { WorldState } from '../simulation/engine/types'
import { CreatorPanel } from '../ui/CreatorPanel'
import { EventLog } from '../ui/EventLog'
import { EVENT_GROUPS, toggleGroup, type EventGroup } from '../ui/eventGroups'
import { HumanInspector, type TabId } from '../ui/HumanInspector'
import { SideRail, type RailItem } from '../ui/SideRail'
import { TimeControls } from '../ui/TimeControls'
import { WorldStatus } from '../ui/WorldStatus'
import { ZoomControls } from '../ui/ZoomControls'
import { NewGameDialog } from './NewGameDialog'
import { DEFAULT_OPTIONS, toSimConfig, type NewGameOptions } from './newGameOptions'
import { createSaver, exportWorld, importWorld, indexedDbStore, loadWorld, migrateLegacySave } from './saveGame'
import { SimulationStore, useSimulation, type Snapshot } from './store'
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

  const replaceWorld = (world: WorldState) => {
    const next = installWorld(world)
    setStore(next.store)
    setWorldId(next.id)
    setDialogOpen(false)
  }

  const importFile = async (file: Blob) => {
    const world = await importWorld(file)
    if (world) replaceWorld(world)
    return world !== null
  }

  return (
    <div className="relative h-full w-full bg-slate-950">
      {store && <Game store={store} onNewGame={() => setDialogOpen(true)} onImport={importFile} />}
      {!booted && <p className="absolute inset-0 m-0 flex items-center justify-center text-slate-400">กำลังโหลด…</p>}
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

const SAVE_LABELS = {
  idle: 'บันทึก',
  saved: 'บันทึกแล้ว',
  failed: 'บันทึกไม่สำเร็จ',
  badFile: 'บันทึก',
} as const

type SaveNote = 'saved' | 'failed' | 'badFile'

const HEADER_BUTTON_CLASS =
  'whitespace-nowrap rounded border border-slate-600 px-2 py-1 text-sm text-slate-200 hover:bg-slate-700'

interface GameProps {
  store: SimulationStore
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
 * @returns True when the player agrees.
 */
function confirmImport(): boolean {
  const warning = autosaveEnabled
    ? 'นำเข้าไฟล์จะแทนที่โลกปัจจุบันและทับเซฟเดิม ต้องการดำเนินการต่อหรือไม่?'
    : 'นำเข้าไฟล์จะแทนที่โลกปัจจุบัน ต้องการดำเนินการต่อหรือไม่?'
  return window.confirm(warning)
}

/**
 * The Save, Export and Import actions of the header, with the note that flashes after each.
 *
 * @param store - The store whose world is saved or exported.
 * @param onImport - Replaces the world with a file; resolves false when the file is unusable.
 * @returns The Save button label, whether the last import failed, and the three actions.
 */
function useSaveControls(store: SimulationStore, onImport: (file: Blob) => Promise<boolean>) {
  const [saveNote, setSaveNote] = useState<SaveNote | null>(null)
  const flash = (note: SaveNote) => {
    setSaveNote(note)
    window.setTimeout(() => setSaveNote(null), 2000)
  }
  const manualSave = () => {
    if (activeStore !== store) return
    void saver.save(store.world).then((ok) => flash(ok ? 'saved' : 'failed'))
  }
  const exportFile = () => {
    downloadWorld(store.world).catch(() => {
      flash('failed')
    })
  }
  const importFile = async (file: File | undefined) => {
    if (!file || !confirmImport()) return
    if (!(await onImport(file))) flash('badFile')
  }
  return {
    saveLabel: SAVE_LABELS[saveNote ?? 'idle'],
    badFile: saveNote === 'badFile',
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
 * Esc ends the Creator's tool (V2.1, D-078). The rail has no key handling of its own.
 *
 * @param store - The store whose tool is reset.
 */
function useEscapeEndsTool(store: SimulationStore): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') store.setTool('select')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
}

/**
 * Saves the world on a timer and when the page hides, unless autosave is off or the store was replaced.
 *
 * @param store - The store whose world is saved.
 */
function useAutosave(store: SimulationStore): void {
  useEffect(() => {
    if (!autosaveEnabled) return
    const save = () => {
      if (activeStore === store) void saver.save(store.world)
    }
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
  const openRailPanel = (id: string | null) => {
    if (id !== CREATOR_PANEL) store.setTool('select')
    setOpenPanel(id)
  }
  return { openPanel, openRailPanel }
}

/**
 * A bordered button of the header bar.
 *
 * @param props - The click handler and the label.
 * @returns The button.
 */
function HeaderButton({ onClick, children }: Readonly<{ onClick: () => void; children: ReactNode }>) {
  return (
    <button type="button" onClick={onClick} className={HEADER_BUTTON_CLASS}>
      {children}
    </button>
  )
}

/**
 * The import button: a label around a hidden file input that takes a `.gz` save.
 *
 * @param props - The label text and the handler that gets the chosen file.
 * @returns The label with its input.
 */
function ImportButton({ label, onFile }: Readonly<{ label: string; onFile: (file: File | undefined) => void }>) {
  return (
    <label className={`cursor-pointer ${HEADER_BUTTON_CLASS}`}>
      {label}
      <input
        type="file"
        accept=".gz,application/gzip"
        className="hidden"
        onChange={(event) => {
          onFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
    </label>
  )
}

interface HeaderProps {
  store: SimulationStore
  snapshot: Snapshot
  save: ReturnType<typeof useSaveControls>
  onNewGame: () => void
}

/**
 * The top bar: title, seed, save, export, import, new game, time and zoom controls.
 *
 * @param props - The store, its snapshot, the save actions and the New Game handler.
 * @returns The header.
 */
function GameHeader({ store, snapshot, save, onNewGame }: Readonly<HeaderProps>) {
  return (
    <header className="flex shrink-0">
      <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur">
        <h1 className="m-0 whitespace-nowrap text-base font-semibold">Living World</h1>
        <span className="whitespace-nowrap text-sm text-slate-400">Seed: {snapshot.seed}</span>
        {!autosaveEnabled && <span className="whitespace-nowrap text-sm text-amber-300">ไม่บันทึกอัตโนมัติ</span>}
        <HeaderButton onClick={save.manualSave}>{save.saveLabel}</HeaderButton>
        <HeaderButton onClick={save.exportFile}>ส่งออก</HeaderButton>
        <ImportButton label={save.badFile ? 'ไฟล์ใช้ไม่ได้' : 'นำเข้า'} onFile={(file) => void save.importFile(file)} />
        <HeaderButton onClick={onNewGame}>โลกใหม่</HeaderButton>
        <TimeControls
          tick={snapshot.tick}
          paused={snapshot.paused}
          speed={snapshot.speed}
          effectiveSpeed={snapshot.effectiveSpeed}
          onPause={store.setPaused}
          onSpeed={store.setSpeed}
        />
        <ZoomControls zoom={snapshot.zoom} onZoomIn={store.zoomIn} onZoomOut={store.zoomOut} />
      </div>
    </header>
  )
}

/**
 * The side rail item with the human inspector.
 *
 * @param store - The store whose actions the inspector calls.
 * @param snapshot - The current snapshot.
 * @param tab - The open inspector tab.
 * @param onTab - Changes the inspector tab.
 * @returns The rail item.
 */
function inspectorItem(store: SimulationStore, snapshot: Snapshot, tab: TabId, onTab: (tab: TabId) => void): RailItem {
  return {
    id: 'inspector',
    title: 'ตัวละคร',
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
 * @returns The rail item.
 */
function creatorItem(store: SimulationStore, snapshot: Snapshot): RailItem {
  return {
    id: CREATOR_PANEL,
    title: 'ผู้สร้าง',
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
 * @returns The inspector, Creator, world status and event log items.
 */
function railItems(
  store: SimulationStore,
  snapshot: Snapshot,
  tab: TabId,
  onTab: (tab: TabId) => void,
  log: { active: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void },
): RailItem[] {
  return [
    inspectorItem(store, snapshot, tab, onTab),
    creatorItem(store, snapshot),
    {
      id: 'status',
      title: 'สถานะโลก',
      icon: Activity,
      content: <WorldStatus tick={snapshot.tick} status={snapshot.worldStatus} />,
    },
    {
      id: 'log',
      title: 'บันทึกเหตุการณ์',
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

/**
 * The running game: Phaser canvas, header and side rail over one store.
 *
 * @param props - The store, the New Game handler and the import handler.
 * @returns The game screen.
 */
function Game({ store, onNewGame, onImport }: Readonly<GameProps>) {
  const container = useRef<HTMLDivElement>(null)
  const snapshot = useSimulation(store)
  const [inspectorTab, setInspectorTab] = useState<TabId>('needs')
  const { openPanel, openRailPanel } = useRailPanel(store)
  const [logGroups, setLogGroups] = useState<ReadonlySet<EventGroup>>(() => new Set(EVENT_GROUPS))
  const log = { active: logGroups, onToggle: (group: EventGroup) => setLogGroups((groups) => toggleGroup(groups, group)) }
  const save = useSaveControls(store, onImport)
  useStoreClock(store)
  useEscapeEndsTool(store)
  useAutosave(store)
  usePhaserGame(store, container)

  return (
    <main className="relative h-full w-full overflow-hidden font-sans text-slate-100">
      <div ref={container} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {snapshot.worldStatus.extinct && (
        <output className="pointer-events-none absolute inset-x-0 top-1/3 z-10 mx-auto block w-fit rounded-lg border border-rose-500 bg-slate-900/95 px-6 py-4 text-center text-lg font-semibold text-rose-300 shadow-lg">
          ไม่มีผู้อยู่อาศัยเหลืออยู่แล้ว
        </output>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3">
        <GameHeader store={store} snapshot={snapshot} save={save} onNewGame={onNewGame} />
        <div className="flex min-h-0 flex-1 justify-end">
          <SideRail items={railItems(store, snapshot, inspectorTab, setInspectorTab, log)} openId={openPanel} onOpen={openRailPanel} />
        </div>
      </div>
    </main>
  )
}
