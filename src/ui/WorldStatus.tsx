import type { WorldSummary } from '../simulation/worldStatus'
import './worldStatus.css'

interface Props {
  tick: number
  status: WorldSummary
}

/** Stub from C0. C3 fills it in. */
export function WorldStatus({ status }: Props) {
  return (
    <section className="world-status">
      <h2>สถานะโลก</h2>
      <p>ประชากร {status.population}</p>
    </section>
  )
}
