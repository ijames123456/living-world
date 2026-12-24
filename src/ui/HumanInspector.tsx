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

export type { TabId }

/**
 * Body of the Human Inspector panel. On wide screens a selected human takes two columns: picker
 * and summary on the left, tabs on the right.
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
    <div className={selected ? 'wide:grid wide:grid-cols-2 wide:items-start wide:gap-x-4' : undefined}>
      <div className="min-w-0">
        <HumanPicker humans={humans} selected={selected} onSelect={onSelect} following={following} onFollow={onFollow} />
        {selected && <Summary human={selected} tick={tick} names={names} alarmTicks={alarmTicks} />}
        {!selected && departed && <Departed record={departed} names={names} />}
        {!selected && !departed && (
          <p className="mb-0 mt-3 text-muted">{m.inspector.pickHint}</p>
        )}
      </div>
      {selected && <Details human={selected} names={names} hpMax={hpMax} tab={tab} onTab={onTab} />}
    </div>
  )
}

/**
 * The tab list and the open tab of the selected human.
 *
 * @param props - The human, the names, the HP limit and the tab state.
 * @returns The tab column.
 */
function Details({ human, names, hpMax, tab, onTab }: Readonly<Pick<DetailsProps, 'human' | 'names' | 'hpMax' | 'tab' | 'onTab'>>) {
  return (
    <div className="min-w-0">
      <InspectorTabList tab={tab} onTab={onTab} />
      <div role="tabpanel" id="human-tabpanel" aria-labelledby={`human-tab-${tab}`} className="mt-2">
        {tabContent(tab, human, names, hpMax)}
      </div>
    </div>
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
      return <Relationships relationships={human.relationships} group={human.group} names={names} />
    case 'experiences':
      return <Experiences experiences={human.experiences} names={names} />
  }
}
