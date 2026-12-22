import type { ReactNode } from 'react'
import type { DeathCause } from '../simulation/engine/types'
import type { WorldSummary } from '../simulation/worldStatus'
import { CAUSE_LABELS } from './labels'
import { formatTime } from './time'

interface Props {
  tick: number
  status: WorldSummary
}

/** Shelters with more places than this show no dots, only the text. */
const MAX_DOTS = 12

const ROW = 'flex items-center justify-between gap-3'
const NUMBER = 'shrink-0 text-right tabular-nums'
const GROUP = 'mt-3 space-y-1 border-t border-slate-700 pt-3'

// A native <meter> (S6819). Colour follows the browser's own optimum / suboptimum / even-less-good state.
const METER =
  'h-2 w-full appearance-none overflow-hidden rounded bg-slate-700 [&::-webkit-meter-bar]:h-2 [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-none [&::-webkit-meter-bar]:bg-slate-700 [&::-webkit-meter-optimum-value]:bg-emerald-500 [&::-webkit-meter-suboptimum-value]:bg-amber-400 [&::-webkit-meter-even-less-good-value]:bg-rose-500 [&:-moz-meter-optimum::-moz-meter-bar]:bg-emerald-500 [&:-moz-meter-sub-optimum::-moz-meter-bar]:bg-amber-400 [&:-moz-meter-sub-sub-optimum::-moz-meter-bar]:bg-rose-500'

/**
 * A titled group of rows.
 *
 * @param props - The accessible label and the rows.
 * @returns The section.
 */
function Group({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <section aria-label={label} className={GROUP}>
      <h3 className="m-0 text-xs font-semibold text-slate-400">{label}</h3>
      {children}
    </section>
  )
}

/**
 * One label and number row.
 *
 * @param props - The label and the value.
 * @returns The row.
 */
function Stat({ label, value }: Readonly<{ label: string; value: ReactNode }>) {
  return (
    <p className={`m-0 ${ROW}`}>
      <span className="min-w-0 wrap-anywhere text-slate-300">{label}</span>
      <strong className={`${NUMBER} font-semibold`}>{value}</strong>
    </p>
  )
}

/**
 * The big date and population at the top of the panel.
 *
 * @param props - The current tick and the population.
 * @returns The summary card.
 */
function SummaryCard({ tick, population }: Readonly<{ tick: number; population: number }>) {
  return (
    <section aria-label="สรุปโลก" className="flex items-end justify-between gap-3 rounded-xl bg-slate-800 p-3">
      <div className="min-w-0">
        <p className="m-0 text-xs text-slate-400">วันและเวลา</p>
        <p className="m-0 text-xl font-bold tabular-nums">{formatTime(tick)}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="m-0 text-xs text-slate-400">ประชากร</p>
        <p className="m-0 text-xl font-bold tabular-nums">{population}</p>
      </div>
    </section>
  )
}

/**
 * Everyone who ever lived: how many, the highest generation, deaths by cause.
 *
 * @param props - The world summary.
 * @returns The population group.
 */
function PopulationGroup({ status }: Readonly<{ status: WorldSummary }>) {
  return (
    <Group label="ประชากรทั้งหมด">
      <Stat label="เกิดมาแล้วทั้งหมด" value={status.everLived} />
      <Stat label="รุ่นสูงสุด" value={status.highestGeneration} />
      {Object.entries(status.deaths).map(([cause, count]) => (
        <Stat key={cause} label={`ตาย: ${CAUSE_LABELS[cause as DeathCause]}`} value={count} />
      ))}
    </Group>
  )
}

/**
 * A label, a native meter and the value as text.
 *
 * @param props - The label, the meter range and the optimum direction.
 * @returns The meter row.
 */
function MeterRow({ label, value, total, max, low, high, optimum }: Readonly<MeterProps>) {
  return (
    <div className="space-y-1">
      <Stat label={label} value={`${value} / ${total}`} />
      <meter aria-label={label} min={0} max={max} low={low} high={high} optimum={optimum} value={value} className={METER} />
    </div>
  )
}

interface MeterProps {
  label: string
  value: number
  /** The real total, shown as text. `max` is the same value clamped to at least 1 for the meter. */
  total: number
  max: number
  low: number
  high: number
  optimum: number
}

/**
 * Food on the map and bushes without food, each as a meter.
 *
 * @param props - The world summary.
 * @returns The resources group.
 */
function ResourcesGroup({ status }: Readonly<{ status: WorldSummary }>) {
  const food = Math.max(1, status.foodCapacity)
  const bushes = Math.max(1, status.bushes)
  return (
    <Group label="ทรัพยากร">
      <MeterRow
        label="อาหารบนแผนที่"
        value={status.foodUnits}
        total={status.foodCapacity}
        max={food}
        low={food * 0.25}
        high={food * 0.5}
        optimum={food}
      />
      <MeterRow
        label="พุ่มที่อาหารหมด"
        value={status.emptyBushes}
        total={status.bushes}
        max={bushes}
        low={bushes * 0.3}
        high={bushes * 0.6}
        optimum={0}
      />
    </Group>
  )
}

/**
 * Dots for the places of one shelter, filled for who rests inside. Decorative only.
 *
 * @param props - How many rest inside and how many places there are.
 * @returns The dots, or nothing when there are too many places.
 */
function ShelterDots({ inside, capacity }: Readonly<{ inside: number; capacity: number }>) {
  if (capacity > MAX_DOTS) return null
  // Key: content plus the count of identical dots before it (filled dots come first).
  const places = Array.from({ length: capacity }, (_, place) =>
    place < inside ? { key: `in-${place}`, filled: true } : { key: `out-${place - inside}`, filled: false },
  )
  return (
    <span aria-hidden="true" className="flex flex-wrap gap-1">
      {places.map(({ key, filled }) => (
        <span key={key} className={`size-2 rounded-full ${filled ? 'bg-sky-400' : 'bg-slate-600'}`} />
      ))}
    </span>
  )
}

/**
 * One row per shelter with who rests inside.
 *
 * @param props - The shelters of the world summary.
 * @returns The shelters group.
 */
function SheltersGroup({ shelters }: Readonly<{ shelters: WorldSummary['shelters'] }>) {
  if (shelters.length === 0) return null
  return (
    <Group label="ที่พัก">
      {shelters.map(({ id, inside, capacity }, index) => (
        <div key={id} className="space-y-1">
          <Stat label={`ที่พัก ${index + 1}`} value={`${inside} / ${capacity}`} />
          <ShelterDots inside={inside} capacity={capacity} />
        </div>
      ))}
    </Group>
  )
}

/**
 * Body of the World Status panel.
 *
 * @param props - The current tick and the world summary.
 * @returns The status card and groups.
 */
export function WorldStatus({ tick, status }: Readonly<Props>) {
  return (
    <div className="min-w-0">
      <SummaryCard tick={tick} population={status.population} />
      {status.everLived > 0 && <PopulationGroup status={status} />}
      <ResourcesGroup status={status} />
      {status.wolves !== undefined && (
        <Group label="สัตว์">
          <Stat label="หมาป่า" value={status.wolves} />
        </Group>
      )}
      <SheltersGroup shelters={status.shelters} />
    </div>
  )
}
