import type { HumanView } from '../app/store'
import { formatSigned } from './formatSigned'
import { useMessages } from './i18n'
import { formatTime } from './time'

/**
 * The Relationships tab: affinity, familiarity and last contact for each human met.
 *
 * @param props - The relationships of the human.
 * @returns The tab content, or a note when nobody was met.
 */
export function Relationships({ relationships }: Readonly<{ relationships: HumanView['relationships'] }>) {
  const m = useMessages()
  return (
    <>
      {relationships.length === 0 ? (
        <p className="m-0 text-slate-400">{m.inspector.metNobody}</p>
      ) : (
        <ul className="m-0 list-none space-y-1 p-0 wrap-anywhere">
          {relationships.map((relationship) => (
            <li key={relationship.humanId} className="rounded-lg bg-slate-800 px-2 py-1.5">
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
