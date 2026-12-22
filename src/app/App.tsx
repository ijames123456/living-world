import * as Phaser from 'phaser'
import { Activity, ScrollText, User, WandSparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { WorldScene } from '../rendering/scenes/WorldScene'
import { createWorld } from '../simulation/engine/createWorld'
import type { WorldState } from '../simulation/engine/types'
import { CreatorPanel } from '../ui/CreatorPanel'
import { EventLog } from '../ui/EventLog'
import { HumanInspector, type TabId } from '../ui/HumanInspector'
import { SideRail } from '../ui/SideRail'
import { TimeControls } from '../ui/TimeControls'
import { WorldStatus } from '../ui/WorldStatus'
import { ZoomControls } from '../ui/ZoomControls'
import { NewGameDialog } from './NewGameDialog'
import { DEFAULT_OPTIONS, toSimConfig, type NewGameOptions } from './newGameOptions'
import { createSaver, exportWorld, importWorld, indexedDbStore, loadWorld, migrateLegacySave } from './saveGame'
import { SimulationStore, useSimulation } from './store'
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

/** `?seed=` makes a New Game world with the default options from that seed; without it, the saved world loads. */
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

export function App() {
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

  // Dev only: copy every event of this world to `.logs/worlds/<id>.jsonl` (T-033).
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

  const replaceWorld = (world: WorldState) => {
    const next = new SimulationStore(world)
    activeStore = next
    const id = newWorldId()
    if (autosaveEnabled) {
      void saver.save(world)
      void db.put(WORLD_ID_RECORD, id).catch(() => undefined)
    }
    setStore(next)
    setWorldId(id)
    setDialogOpen(false)
  }

  const startGame = (options: NewGameOptions) =>
    replaceWorld(createWorld({ seed: options.seed, sim: toSimConfig(options) }))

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
          onStart={startGame}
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

interface GameProps {
  store: SimulationStore
  onNewGame: () => void
  onImport: (file: Blob) => Promise<boolean>
}

function Game({ store, onNewGame, onImport }: Readonly<GameProps>) {
  const container = useRef<HTMLDivElement>(null)
  const snapshot = useSimulation(store)
  const [inspectorTab, setInspectorTab] = useState<TabId>('needs')
  const [openPanel, setOpenPanel] = useState<string | null>(null)
  // Only the open Creator panel arms a tool: closed or switched away, clicks select again (D-078).
  const openRailPanel = (id: string | null) => {
    if (id !== CREATOR_PANEL) store.setTool('select')
    setOpenPanel(id)
  }
  const [saveNote, setSaveNote] = useState<'saved' | 'failed' | 'badFile' | null>(null)
  const saveLabel = SAVE_LABELS[saveNote ?? 'idle']
  const flash = (note: 'saved' | 'failed' | 'badFile') => {
    setSaveNote(note)
    window.setTimeout(() => setSaveNote(null), 2000)
  }
  const manualSave = () => {
    if (activeStore !== store) return
    void saver.save(store.world).then((ok) => flash(ok ? 'saved' : 'failed'))
  }
  const exportFile = () => {
    exportWorld(store.world)
      .then((blob) => {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `living-world-seed${store.world.seed}-tick${store.world.tick}.json.gz`
        link.click()
        // Some browsers read the blob after click() returns; revoke it later.
        window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
      })
      .catch(() => {
        flash('failed')
      })
  }
  const importFile = async (file: File | undefined) => {
    if (!file) return
    const warning = autosaveEnabled
      ? 'นำเข้าไฟล์จะแทนที่โลกปัจจุบันและทับเซฟเดิม ต้องการดำเนินการต่อหรือไม่?'
      : 'นำเข้าไฟล์จะแทนที่โลกปัจจุบัน ต้องการดำเนินการต่อหรือไม่?'
    if (!window.confirm(warning)) return
    if (!(await onImport(file))) flash('badFile')
  }

  useEffect(() => store.start(), [store])

  // Esc ends the Creator's tool (V2.1, D-078). The rail has no key handling of its own.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') store.setTool('select')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])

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
  }, [store])

  return (
    <main className="relative h-full w-full overflow-hidden font-sans text-slate-100">
      <div ref={container} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {snapshot.worldStatus.extinct && (
        <output className="pointer-events-none absolute inset-x-0 top-1/3 z-10 mx-auto block w-fit rounded-lg border border-rose-500 bg-slate-900/95 px-6 py-4 text-center text-lg font-semibold text-rose-300 shadow-lg">
          ไม่มีผู้อยู่อาศัยเหลืออยู่แล้ว
        </output>
      )}
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3">
        <header className="flex shrink-0">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-2 shadow-lg backdrop-blur">
            <h1 className="m-0 whitespace-nowrap text-base font-semibold">Living World</h1>
            <span className="whitespace-nowrap text-sm text-slate-400">Seed: {snapshot.seed}</span>
            {!autosaveEnabled && (
              <span className="whitespace-nowrap text-sm text-amber-300">ไม่บันทึกอัตโนมัติ</span>
            )}
            <button
              type="button"
              onClick={manualSave}
              className="whitespace-nowrap rounded border border-slate-600 px-2 py-1 text-sm text-slate-200 hover:bg-slate-700"
            >
              {saveLabel}
            </button>
            <button
              type="button"
              onClick={exportFile}
              className="whitespace-nowrap rounded border border-slate-600 px-2 py-1 text-sm text-slate-200 hover:bg-slate-700"
            >
              ส่งออก
            </button>
            <label className="cursor-pointer whitespace-nowrap rounded border border-slate-600 px-2 py-1 text-sm text-slate-200 hover:bg-slate-700">
              {saveNote === 'badFile' ? 'ไฟล์ใช้ไม่ได้' : 'นำเข้า'}
              <input
                type="file"
                accept=".gz,application/gzip"
                className="hidden"
                onChange={(event) => {
                  void importFile(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
            </label>
            <button
              type="button"
              onClick={onNewGame}
              className="whitespace-nowrap rounded border border-slate-600 px-2 py-1 text-sm text-slate-200 hover:bg-slate-700"
            >
              โลกใหม่
            </button>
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
        <div className="flex min-h-0 flex-1 justify-end">
          <SideRail
            openId={openPanel}
            onOpen={openRailPanel}
            items={[
              {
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
                    tab={inspectorTab}
                    onTab={setInspectorTab}
                  />
                ),
              },
              {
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
              },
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
                content: <EventLog events={snapshot.events} names={snapshot.names} />,
              },
            ]}
          />
        </div>
      </div>
    </main>
  )
}
