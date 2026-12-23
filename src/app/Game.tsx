import { useEffect, useRef, useState } from 'react'
import { BottomBar } from '../ui/BottomBar'
import { EVENT_GROUPS, toggleGroup, type EventGroup } from '../ui/eventGroups'
import type { TabId } from '../ui/HumanInspector'
import { useMessages } from '../ui/i18n'
import { SideRail } from '../ui/SideRail'
import { TopBar } from '../ui/TopBar'
import { ConnectedMenu } from './ConnectedMenu'
import { railItems, useRailPanel } from './railItems'
import { useSimulation, type SimulationStore, type Snapshot } from './store'
import { useGameMenu } from './useGameMenu'
import { usePhaserGame } from './usePhaserGame'
import { autosaveEnabled, useAutosave, useSaveControls } from './worldSession'

interface GameProps {
  store: SimulationStore
  newGameOpen: boolean
  onNewGame: () => void
  onImport: (file: Blob) => Promise<boolean>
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
export function Game({ store, newGameOpen, onNewGame, onImport }: Readonly<GameProps>) {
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
