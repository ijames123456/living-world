import type { LifeRecord } from '../simulation/engine/types'
import { useMessages } from './i18n'
import { nameIn } from './nameIn'
import { ageInDays, formatTime } from './time'

/**
 * What is left of a human who died: the record only.
 *
 * @param props - The life record and the names.
 * @returns The record view.
 */
export function Departed({
  record,
  names,
}: Readonly<{ record: LifeRecord; names: Readonly<Record<string, string>> }>) {
  const m = useMessages()
  return (
    <>
      <h3 className="mb-0 mt-3 text-base font-semibold">{m.inspector.departed(record.name)}</h3>
      <p className="m-0 text-slate-300">{m.archetype[record.archetype]}</p>
      <p className="m-0 text-slate-300">
        {m.inspector.departedSex(record.sex, record.generation)}
      </p>
      {record.motherId && record.fatherId && (
        <p className="m-0 text-slate-300">
          {m.inspector.departedParents(nameIn(names, record.motherId), nameIn(names, record.fatherId))}
        </p>
      )}
      <p className="m-0">
        {formatTime(record.diedTick ?? 0, m)}: {record.cause ? m.cause[record.cause] : m.inspector.died}{' '}
        {m.inspector.departedAge(ageInDays(record.bornTick, record.diedTick ?? 0))}
      </p>
    </>
  )
}
