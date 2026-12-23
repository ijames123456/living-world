import type { HumanView } from '../app/store'
import { isAlarmed } from '../shared/utils/alarm'
import { useMessages } from './i18n'
import type { DetailsProps } from './inspectorProps'
import { nameIn } from './nameIn'
import { Stat } from './Stat'
import { GROUP } from './styles'
import { ageInDays, formatLastAttack } from './time'

/**
 * The identity card of a human: avatar, name, archetype, sex, age, generation and parents.
 *
 * @param props - The human, the current tick and the names.
 * @returns The card.
 */
function IdentityCard({ human, tick, names }: Readonly<Pick<DetailsProps, 'human' | 'tick' | 'names'>>) {
  const m = useMessages()
  const { life } = human
  return (
    <section aria-label={m.inspector.summaryLabel} className="mt-3 flex items-center gap-3 rounded-xl bg-slate-800 p-3">
      <span
        aria-hidden
        className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-emerald-700 ${human.identity.name.length > 2 ? 'text-sm' : 'text-xl'} font-bold`}
      >
        {human.identity.name}
      </span>
      <div className="min-w-0">
        <h3 className="m-0 text-xl font-bold">{human.identity.name}</h3>
        <p className="m-0 text-slate-300">
          {m.archetype[human.identity.archetype]}
          {life && ` · ${m.inspector.identitySex(life.sex)}`}
        </p>
        {life && (
          <p className="m-0 text-slate-300">
            {m.inspector.identityAge(ageInDays(life.bornTick, tick), life.generation)}
          </p>
        )}
        {life?.motherId && life.fatherId && (
          <p className="m-0 text-slate-300">
            {m.inspector.parents(nameIn(names, life.motherId), nameIn(names, life.fatherId))}
          </p>
        )}
      </div>
    </section>
  )
}

/**
 * The current activity of a human, with an urgent badge when it was chosen by priority.
 *
 * @param props - The activity of the human.
 * @returns The activity row.
 */
function ActivityRow({ activity }: Readonly<{ activity: HumanView['activity'] }>) {
  const m = useMessages()
  const walking = activity.path.length > 0 && activity.kind !== 'explore'
  return (
    <Stat
      label={m.inspector.activity}
      value={
        <>
          {m.activity[activity.kind]}
          {walking && m.inspector.walking}
          {activity.reason === 'priority' && (
            <span className="ml-2 rounded-full bg-amber-700 px-2 py-0.5 text-xs font-semibold">{m.inspector.urgent}</span>
          )}
        </>
      }
    />
  )
}

/**
 * The summary of a human: identity card, wolf bite, activity and inventory.
 *
 * @param props - The human, the current tick, the names and the alarm length.
 * @returns The summary.
 */
export function Summary({ human, tick, names, alarmTicks }: Readonly<Pick<DetailsProps, 'human' | 'tick' | 'names' | 'alarmTicks'>>) {
  const m = useMessages()
  return (
    <>
      <IdentityCard human={human} tick={tick} names={names} />
      <WolfAttack attackedTick={human.life?.lastAttackedTick} tick={tick} alarmTicks={alarmTicks} />
      <div className={GROUP}>
        <ActivityRow activity={human.activity} />
        <Stat label={m.inspector.foodCarried} value={human.inventory.food} />
        <Stat label={m.inspector.woodCarried} value={human.inventory.wood} />
      </div>
    </>
  )
}

/**
 * Last wolf bite and whether the human is alarmed now; nothing if it was never bitten.
 *
 * @param props - The tick of the bite, the current tick and the alarm length.
 * @returns The note, or null.
 */
function WolfAttack({
  attackedTick,
  tick,
  alarmTicks,
}: Readonly<{ attackedTick?: number; tick: number; alarmTicks?: number }>) {
  const m = useMessages()
  const label = formatLastAttack(attackedTick, tick, m)
  if (label === null) return null
  const alarm = isAlarmed(attackedTick, tick, alarmTicks)
  return (
    <p className={`m-0 mt-2 rounded-lg border px-3 py-2 ${alarm ? 'border-rose-500 bg-rose-950 text-rose-300' : 'border-slate-700 text-slate-300'}`}>
      {label}
      {alarm && m.inspector.alarmed}
    </p>
  )
}
