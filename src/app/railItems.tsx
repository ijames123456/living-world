import { Activity, ScrollText, User, WandSparkles } from 'lucide-react'
import { useState } from 'react'
import { CreatorPanel } from '../ui/CreatorPanel'
import { EventLog } from '../ui/EventLog'
import type { EventGroup } from '../ui/eventGroups'
import { HumanInspector, type TabId } from '../ui/HumanInspector'
import type { Messages } from '../ui/i18n/messages'
import type { RailItem } from '../ui/SideRail'
import { WorldStatus } from '../ui/WorldStatus'
import type { SimulationStore, Snapshot } from './store'

/** The rail id of the Creator panel, the only one under which a tool stays armed. */
const CREATOR_PANEL = 'creator'

/**
 * Which side rail panel is open. Only the open Creator panel arms a tool: closed or switched
 * away, clicks select again (D-078).
 *
 * @param store - The store whose tool is reset when another panel opens.
 * @returns The open panel id and the function that opens one.
 */
export function useRailPanel(store: SimulationStore) {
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
export function railItems(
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
