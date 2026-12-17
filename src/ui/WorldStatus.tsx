import { Fragment } from 'react'
import type { DeathCause } from '../simulation/engine/types'
import type { WorldSummary } from '../simulation/worldStatus'
import { CAUSE_LABELS } from './labels'
import { formatTime } from './time'

interface Props {
  tick: number
  status: WorldSummary
}

/** Body of the World Status panel. */
export function WorldStatus({ tick, status }: Readonly<Props>) {
  return (
    <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
      <dt>วันและเวลา</dt>
      <dd className="m-0 text-right tabular-nums">{formatTime(tick)}</dd>
      <dt>ประชากร</dt>
      <dd className="m-0 text-right tabular-nums">{status.population}</dd>
      {status.everLived > 0 && (
        <>
          <dt>เกิดมาแล้วทั้งหมด</dt>
          <dd className="m-0 text-right tabular-nums">{status.everLived}</dd>
          <dt>รุ่นสูงสุด</dt>
          <dd className="m-0 text-right tabular-nums">{status.highestGeneration}</dd>
          {Object.entries(status.deaths).map(([cause, count]) => (
            <Fragment key={cause}>
              <dt>ตาย: {CAUSE_LABELS[cause as DeathCause]}</dt>
              <dd className="m-0 text-right tabular-nums">{count}</dd>
            </Fragment>
          ))}
        </>
      )}
      <dt>อาหารบนแผนที่</dt>
      <dd className="m-0 text-right tabular-nums">
        {status.foodUnits} / {status.foodCapacity}
      </dd>
      <dt>พุ่มที่อาหารหมด</dt>
      <dd className="m-0 text-right tabular-nums">
        {status.emptyBushes} / {status.bushes}
      </dd>
      {status.wolves !== undefined && (
        <>
          <dt>หมาป่า</dt>
          <dd className="m-0 text-right tabular-nums">{status.wolves}</dd>
        </>
      )}
      {status.shelters.map(({ id, inside, capacity }, index) => (
        <Fragment key={id}>
          <dt>ที่พัก {index + 1}</dt>
          <dd className="m-0 text-right tabular-nums">
            {inside} / {capacity}
          </dd>
        </Fragment>
      ))}
    </dl>
  )
}
