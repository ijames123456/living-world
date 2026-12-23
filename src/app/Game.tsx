import { useEffect, useRef, useState } from 'react'
import { BottomBar } from '../ui/BottomBar'
import { EVENT_GROUPS, toggleGroup, type EventGroup } from '../ui/eventGroups'
import { HumanCards } from '../ui/HumanCards'
import type { TabId } from '../ui/HumanInspector'
import { useMessages } from '../ui/i18n'
import { PanelDock } from '../ui/PanelDock'
import { TopBar } from '../ui/TopBar'
import { ConnectedMenu } from './ConnectedMenu'
import { dockItems, useDockPanel } from './dockItems'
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
      paused={snapshot.paused}
      speed={snapshot.speed}
      zoom={snapshot.zoom}
      onPause={store.setPaused}
      onSpeed={store.setSpeed}
      onZoomIn={store.zoomIn}
      onZoomOut={store.zoomOut}
    />
  )
}

/**
 * What sits along the bottom: the human cards above the time bar. While a panel is open on a small
 * screen the cards give it their space, and on a phone the time bar moves to the top.
 *
 * @param props - The store, its snapshot and whether a panel is open.
 * @returns The bottom area.
 */
function BottomArea({ store, snapshot, panelOpen }: Readonly<{ store: SimulationStore; snapshot: Snapshot; panelOpen: boolean }>) {
  // Order 0 puts it right under the top bar, leaving the bottom to the panel sheet.
  const place = panelOpen ? 'max-md:order-0' : ''
  return (
    <div className={`flex min-w-0 shrink-0 flex-col gap-2 max-wide:order-2 wide:col-span-2 wide:justify-self-stretch ${place}`}>
      <div className={panelOpen ? 'flex min-w-0 flex-col cramped:hidden' : 'flex min-w-0 flex-col'}>
        <HumanCards
          humans={snapshot.humans}
          tick={snapshot.tick}
          alarmTicks={snapshot.alarmTicks}
          hpMax={snapshot.hpMax}
          selectedId={snapshot.selectedHumanId}
          onSelect={store.selectHuman}
          onFollow={store.setFollowing}
        />
      </div>
      <BottomControls store={store} snapshot={snapshot} />
    </div>
  )
}

/**
 * The top left bar wired to the snapshot and the menu.
 *
 * @param props - The store, its snapshot and the menu state.
 * @returns The bar.
 */
function TopControls({ snapshot, menu }: Readonly<{ snapshot: Snapshot; menu: ReturnType<typeof useGameMenu> }>) {
  return (
    <TopBar
      tick={snapshot.tick}
      speed={snapshot.speed}
      effectiveSpeed={snapshot.effectiveSpeed}
      population={snapshot.worldStatus.population}
      autosave={autosaveEnabled}
      menuOpen={menu.open}
      menuButton={menu.button}
      onOpenMenu={() => menu.setOpen(true)}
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
    <output className="pointer-events-none absolute inset-x-0 top-1/3 mx-auto block w-fit max-w-[calc(100%-1.5rem)] pixel-frame border-rose-500 bg-panel px-6 py-4 text-center text-lg font-semibold text-rose-300">
      {m.app.extinct}
    </output>
  )
}

/**
 * The running game: Phaser canvas, top bar, panel dock, human cards, bottom bar and menu over one store.
 *
 * @param props - The store, whether New Game is open, the New Game handler and the import handler.
 * @returns The game screen.
 */
export function Game({ store, newGameOpen, onNewGame, onImport }: Readonly<GameProps>) {
  const container = useRef<HTMLDivElement>(null)
  const snapshot = useSimulation(store)
  const m = useMessages()
  const [inspectorTab, setInspectorTab] = useState<TabId>('needs')
  const { openPanel, openDockPanel } = useDockPanel(store)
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
    <main inert={newGameOpen} className="relative h-full w-full overflow-hidden font-sans text-fg">
      <div ref={container} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
      {snapshot.worldStatus.extinct && <ExtinctNotice />}
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-3 wide:grid wide:grid-cols-[minmax(0,1fr)_auto] wide:grid-rows-[auto_minmax(0,1fr)_auto] wide:justify-items-start">
        <TopControls snapshot={snapshot} menu={menu} />
        <PanelDock items={dockItems(store, snapshot, inspectorTab, setInspectorTab, log, m)} openId={openPanel} onOpen={openDockPanel} />
        <BottomArea store={store} snapshot={snapshot} panelOpen={openPanel !== null} />
      </div>
      {menu.open && <ConnectedMenu seed={snapshot.seed} save={save} onClose={() => menu.setOpen(false)} onNewGame={onNewGame} />}
    </main>
  )
}
