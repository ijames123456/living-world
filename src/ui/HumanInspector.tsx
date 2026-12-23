import type { ReactNode } from 'react'
import type { HumanView } from '../app/store'
import { Departed } from './Departed'
import { Experiences } from './ExperiencesTab'
import { HumanPicker } from './HumanPicker'
import { useMessages } from './i18n'
import type { DetailsProps, Props } from './inspectorProps'
import { Summary } from './InspectorSummary'
import type { TabId } from './inspectorTabs'
import { InspectorTabList } from './InspectorTabList'
import { Knowledge } from './KnowledgeTab'
import { Needs } from './NeedsTab'
import { Personality } from './PersonalityTab'
import { Relationships } from './RelationshipsTab'
import { watchList } from './watchList'
import { WatchSection } from './WatchSection'

export type { TabId }

/**
 * Body of the Human Inspector panel.
 *
 * @param props - The humans, records, selection and tab state.
 * @returns The panel body.
 */
export function HumanInspector({ humans, records, names, hpMax, alarmTicks, selectedId, tick, onSelect, following, onFollow, tab, onTab }: Readonly<Props>) {
  const m = useMessages()
  const selected = humans.find((human) => human.id === selectedId)
  const record = selectedId === null ? undefined : records[selectedId]
  const departed = record?.diedTick === null ? undefined : record
  return (
    <div>
      <WatchSection entries={watchList({ humans, tick, alarmTicks, hpMax })} onSelect={onSelect} onFollow={onFollow} />
      <HumanPicker humans={humans} selected={selected} onSelect={onSelect} following={following} onFollow={onFollow} />
      {selected && <Details human={selected} tick={tick} names={names} hpMax={hpMax} alarmTicks={alarmTicks} tab={tab} onTab={onTab} />}
      {!selected && departed && <Departed record={departed} names={names} />}
      {!selected && !departed && (
        <p className="mb-0 mt-3 text-slate-400">{m.inspector.pickHint}</p>
      )}
    </div>
  )
}

/**
 * The details of the selected human: summary, tab list and the open tab.
 *
 * @param props - The human, the world tick, the names, the limits and the tab state.
 * @returns The details block.
 */
function Details({ human, tick, names, hpMax, alarmTicks, tab, onTab }: Readonly<DetailsProps>) {
  return (
    <>
      <Summary human={human} tick={tick} names={names} alarmTicks={alarmTicks} />
      <InspectorTabList tab={tab} onTab={onTab} />
      <div role="tabpanel" id="human-tabpanel" aria-labelledby={`human-tab-${tab}`} className="mt-2">
        {tabContent(tab, human, names, hpMax)}
      </div>
    </>
  )
}

/**
 * The content of the open inspector tab.
 *
 * @param tab - The open tab.
 * @param human - The selected human.
 * @param names - The names by human id.
 * @param hpMax - The most HP a human can have.
 * @returns The tab content.
 */
function tabContent(tab: TabId, human: HumanView, names: Readonly<Record<string, string>>, hpMax: number): ReactNode {
  switch (tab) {
    case 'needs':
      return <Needs human={human} hpMax={hpMax} />
    case 'knowledge':
      return <Knowledge knowledge={human.knowledge} heard={human.heard} />
    case 'personality':
      return <Personality human={human} />
    case 'relationships':
      return <Relationships relationships={human.relationships} />
    case 'experiences':
      return <Experiences experiences={human.experiences} names={names} />
  }
}
