import type { HumanView } from '../app/store'
import type { NeedKind } from '../simulation/engine/types'
import { useMessages } from './i18n'
import { meterClass } from './meterStyles'
import { Stat } from './Stat'

/**
 * Visible "critical" text, so colour is not the only signal.
 * @returns The badge.
 */
function CriticalBadge() {
  const m = useMessages()
  return <span className="ml-1 rounded bg-rose-950 px-1 text-xs font-semibold text-rose-300">{m.inspector.critical}</span>
}

interface MeterRowProps {
  label: string
  value: number
  max: number
  critical: boolean
}

/**
 * A label with its number above a full width meter, rose with a "critical" text when critical.
 *
 * @param props - The label, the value, the maximum and whether it is critical.
 * @returns The meter row.
 */
function MeterRow({ label, value, max, critical }: Readonly<MeterRowProps>) {
  return (
    <div className="space-y-1">
      <Stat
        critical={critical}
        label={
          <>
            {label}
            {critical && <CriticalBadge />}
          </>
        }
        value={value}
      />
      <meter aria-label={label} min={0} max={max} value={value} className={meterClass(critical)} />
    </div>
  )
}

/**
 * The health meter of a human, critical below 30% of the maximum.
 *
 * @param props - The life data and the maximum HP.
 * @returns The meter row.
 */
function Health({ life, max }: Readonly<{ life: NonNullable<HumanView['life']>; max: number }>) {
  const m = useMessages()
  const hp = Math.max(0, Math.ceil(life.hp))
  return <MeterRow label={m.inspector.health} value={hp} max={max} critical={hp < max * 0.3} />
}

/**
 * The Needs tab: health when the human has a life, then one meter per need, red when critical.
 *
 * @param props - The human and the maximum HP.
 * @returns The tab content.
 */
export function Needs({ human, hpMax }: Readonly<{ human: HumanView; hpMax: number }>) {
  const m = useMessages()
  return (
    <div className="space-y-1">
      {human.life && <Health life={human.life} max={hpMax} />}
      {(Object.keys(m.need) as NeedKind[]).map((need) => (
        <MeterRow
          key={need}
          label={m.need[need]}
          value={Math.floor(human.needs[need])}
          max={100}
          critical={human.status.critical.includes(need)}
        />
      ))}
    </div>
  )
}
