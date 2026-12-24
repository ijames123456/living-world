import type { HumanView } from '../app/store'
import { formatSigned } from './formatSigned'
import { GroupBeliefSection } from './GroupBeliefSection'
import { useMessages } from './i18n'
import { formatTime } from './time'

interface RelationshipsProps {
  relationships: HumanView['relationships']
  group?: HumanView['group']
  names: Readonly<Record<string, string>>
}

/**
 * The Relationships tab: affinity, familiarity and last contact for each human met.
 *
 * @param props - The relationships of the human, its group and the names.
 * @returns The group when communities are on, then the list, or a note when nobody was met.
 */
export function Relationships({ relationships, group, names }: Readonly<RelationshipsProps>) {
  const m = useMessages()
  return (
    <>
      {group !== undefined && (
        <div className="mb-2">
          <GroupBeliefSection group={group} names={names} />
        </div>
      )}
      {relationships.length === 0 ? (
        <p className="m-0 text-muted">{m.inspector.metNobody}</p>
      ) : (
        <ul className="m-0 list-none space-y-1 p-0 wrap-anywhere">
          {relationships.map((relationship) => (
            <li key={relationship.humanId} className="rounded-lg bg-track px-2 py-1.5">
              <strong>{relationship.name}</strong>
              <dl className="m-0 mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                <dt>{m.inspector.affinity}</dt>
                <dd className="m-0 text-right">{formatSigned(Math.round(relationship.affinity))}</dd>
                <dt>{m.inspector.familiarity}</dt>
                <dd className="m-0 text-right">{Math.round(relationship.familiarity)}</dd>
                <dt>{m.inspector.lastContact}</dt>
                <dd className="m-0 text-right">
                  {relationship.lastInteractionTick === null
                    ? m.inspector.never
                    : formatTime(relationship.lastInteractionTick, m)}
                </dd>
                <dt>{m.inspector.lastSeen}</dt>
                <dd className="m-0 text-right">{formatTime(relationship.lastSeenTick, m)}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
