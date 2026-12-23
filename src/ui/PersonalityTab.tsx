import type { HumanView } from '../app/store'
import type { Traits } from '../simulation/engine/types'
import { actsLike } from '../simulation/selectors'
import { useMessages } from './i18n'
import { Stat } from './Stat'

/**
 * A trait as a percentage, with the change since birth when there is one.
 *
 * @param now - The current value.
 * @param innate - The birth value; absent without trait drift.
 * @returns For example `56% (+6)`.
 */
function traitText(now: number, innate: number | undefined): string {
  const percent = Math.round(now * 100)
  const change = innate === undefined ? 0 : percent - Math.round(innate * 100)
  if (change === 0) return `${percent}%`
  const sign = change > 0 ? '+' : ''
  return `${percent}% (${sign}${change})`
}

/**
 * The Personality tab: each trait as a percentage, its change since birth, and the archetype the
 * human now behaves like when that differs.
 *
 * @param props - The selected human.
 * @returns The tab content.
 */
export function Personality({ human }: Readonly<{ human: HumanView }>) {
  const { personality, innate } = human
  const like = actsLike(human)
  const m = useMessages()
  return (
    <div className="space-y-1">
      {like && <p className="m-0 text-slate-300">{m.inspector.actsLike(m.archetype[like])}</p>}
      {(Object.keys(m.trait) as (keyof Traits)[]).map((trait) => (
        <Stat key={trait} label={m.trait[trait]} value={traitText(personality[trait], innate?.[trait])} />
      ))}
    </div>
  )
}
