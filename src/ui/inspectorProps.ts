import type { HumanView } from '../app/store'
import type { LifeRecord } from '../simulation/engine/types'
import type { TabId } from './inspectorTabs'

export interface Props {
  humans: HumanView[]
  records: Readonly<Record<string, LifeRecord>>
  names: Readonly<Record<string, string>>
  hpMax: number
  /** Ticks of alarm after a wolf bite; absent without wolves. */
  alarmTicks?: number
  selectedId: string | null
  /** Current world tick, for ages. */
  tick: number
  onSelect: (id: string) => void
  following: boolean
  onFollow: (following: boolean) => void
  /** Owned by the caller, so the tab survives closing the panel. */
  tab: TabId
  onTab: (tab: TabId) => void
}

export interface DetailsProps {
  human: HumanView
  tick: number
  hpMax: number
  alarmTicks?: number
  names: Readonly<Record<string, string>>
  tab: TabId
  onTab: (tab: TabId) => void
}
