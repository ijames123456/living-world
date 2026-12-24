import { Activity, ScrollText, User, WandSparkles } from 'lucide-react'
import { useState } from 'react'
import { CreatorPanel } from '../ui/CreatorPanel'
import { EventLog } from '../ui/EventLog'
import type { EventGroup } from '../ui/eventGroups'
import { HumanInspector, type TabId } from '../ui/HumanInspector'
import type { Messages } from '../ui/i18n/messages'
import type { DockItem } from '../ui/PanelDock'
import { WorldStatus } from '../ui/WorldStatus'
import type { SimulationStore, Snapshot } from './store'

/** The dock id of the Creator panel, the only one under which a tool stays armed. */
const CREATOR_PANEL = 'creator'

/**
 * Which dock panel is open. Only the open Creator panel arms a tool: closed or switched
 * away, clicks select again (D-078).
 *
 * @param store - The store whose tool is reset when another panel opens.
 * @returns The open panel id and the function that opens one.
 */
export function useDockPanel(store: SimulationStore) {
  const [openPanel, setOpenPanel] = useState<string | null>(null)
  /**
   * Opens a dock panel and, unless it is the Creator panel, goes back to the select tool.
   *
   * @param id - The panel to open, or null to close.
   */
  const openDockPanel = (id: string | null) => {
    if (id !== CREATOR_PANEL) store.setTool('select')
    setOpenPanel(id)
  }
  return { openPanel, openDockPanel }
}

/**
 * The dock item with the human inspector.
 *
 * @param store - The store whose actions the inspector calls.
 * @param snapshot - The current snapshot.
 * @param tab - The open inspector tab.
 * @param onTab - Changes the inspector tab.
 * @param m - The language of the title.
 * @returns The dock item.
 */
function inspectorItem(store: SimulationStore, snapshot: Snapshot, tab: TabId, onTab: (tab: TabId) => void, m: Messages): DockItem {
  return {
    id: 'inspector',
    title: m.app.panel.inspector,
    icon: User,
    twoColumn: true,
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
 * The dock item with the Creator panel.
 *
 * @param store - The store whose actions the panel calls.
 * @param snapshot - The current snapshot.
 * @param m - The language of the title.
 * @returns The dock item.
 */
function creatorItem(store: SimulationStore, snapshot: Snapshot, m: Messages): DockItem {
  return {
    id: CREATOR_PANEL,
    title: m.app.panel.creator,
    icon: WandSparkles,
    // With a tool armed the map must stay tappable (D-089).
    keepLow: snapshot.tool !== 'select',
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
 * The World Status panel.
 *
 * @param store - The store the panel calls.
 * @param snapshot - The current snapshot.
 * @param m - The language of the title.
 * @returns The dock item.
 */
function statusItem(store: SimulationStore, snapshot: Snapshot, m: Messages): DockItem {
  return {
    id: 'status',
    title: m.app.panel.status,
    icon: Activity,
    content: (
      <WorldStatus
        tick={snapshot.tick}
        status={snapshot.worldStatus}
        names={snapshot.names}
        onFocusShelter={store.focusShelter}
        communities={snapshot.communities}
        onFocusGroup={store.focusGroup}
      />
    ),
  }
}

/**
 * All dock items in display order.
 *
 * @param store - The store the panels call.
 * @param snapshot - The current snapshot.
 * @param tab - The open inspector tab.
 * @param onTab - Changes the inspector tab.
 * @param log - The Event Log filter, kept here so it survives the panel closing.
 * @param m - The language of the titles.
 * @returns The inspector, world status, event log and Creator items.
 */
export function dockItems(
  store: SimulationStore,
  snapshot: Snapshot,
  tab: TabId,
  onTab: (tab: TabId) => void,
  log: { active: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void },
  m: Messages,
): DockItem[] {
  return [
    inspectorItem(store, snapshot, tab, onTab, m),
    statusItem(store, snapshot, m),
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
    creatorItem(store, snapshot, m),
  ]
}
