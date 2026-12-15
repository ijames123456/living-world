import type { WorldSummary } from '../simulation/worldStatus'
import { formatTime } from './time'
import './worldStatus.css'

interface Props {
  tick: number
  status: WorldSummary
}

export function WorldStatus({ tick, status }: Props) {
  return (
    <section className="world-status">
      <h2>สถานะโลก</h2>
      <dl>
        <dt>วันและเวลา</dt>
        <dd>{formatTime(tick)}</dd>
        <dt>ประชากร</dt>
        <dd>{status.population}</dd>
        <dt>อาหารบนแผนที่</dt>
        <dd>
          {status.foodUnits} / {status.foodCapacity}
        </dd>
        <dt>พุ่มที่อาหารหมด</dt>
        <dd>
          {status.emptyBushes} / {status.bushes}
        </dd>
      </dl>
    </section>
  )
}
