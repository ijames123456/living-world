import type { CommunitySummary } from '../simulation/communityView'
import type { DeathCause } from '../simulation/engine/types'
import type { WorldSummary } from '../simulation/worldStatus'
import { Group } from './Group'
import { GroupsGroup } from './GroupsGroup'
import { useMessages } from './i18n'
import type { Messages } from './i18n/messages'
import { Stat } from './Stat'
import { CONTROL } from './styles'
import { formatTime } from './time'

interface Props {
  tick: number
  status: WorldSummary
  /** Names of the living and the dead, by id. */
  names: Readonly<Record<string, string>>
  onFocusShelter: (id: string) => void
  /** Absent with communities off. */
  communities?: CommunitySummary
  onFocusGroup?: (id: string) => void
}

/** Shelters with more places than this show no dots, only the text. */
const MAX_DOTS = 12

// A native <meter> (S6819). Colour follows the browser's own optimum / suboptimum / even-less-good state.
const METER =
  'h-2 w-full appearance-none overflow-hidden rounded bg-track [&::-webkit-meter-bar]:h-2 [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-none [&::-webkit-meter-bar]:bg-track [&::-webkit-meter-optimum-value]:bg-none [&::-webkit-meter-suboptimum-value]:bg-none [&::-webkit-meter-even-less-good-value]:bg-none [&::-webkit-meter-optimum-value]:bg-emerald-500 [&::-webkit-meter-suboptimum-value]:bg-orange-400 [&::-webkit-meter-even-less-good-value]:bg-rose-500 [&:-moz-meter-optimum::-moz-meter-bar]:bg-emerald-500 [&:-moz-meter-sub-optimum::-moz-meter-bar]:bg-orange-400 [&:-moz-meter-sub-sub-optimum::-moz-meter-bar]:bg-rose-500'

/**
 * The big date and population at the top of the panel.
 *
 * @param props - The current tick and the population.
 * @returns The summary card.
 */
function SummaryCard({ tick, population }: Readonly<{ tick: number; population: number }>) {
  const m = useMessages()
  return (
    <section aria-label={m.world.summary} className="flex items-end justify-between gap-3 rounded-xl bg-track p-3">
      <div className="min-w-0">
        <p className="m-0 text-xs text-muted">{m.world.dateTime}</p>
        <p className="m-0 text-xl font-bold tabular-nums">{formatTime(tick, m)}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="m-0 text-xs text-muted">{m.world.population}</p>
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
  const m = useMessages()
  return (
    <Group label={m.world.allTime}>
      <Stat label={m.world.everLived} value={status.everLived} />
      <Stat label={m.world.highestGeneration} value={status.highestGeneration} />
      {Object.entries(status.deaths).map(([cause, count]) => (
        <Stat key={cause} label={m.world.deaths(m.cause[cause as DeathCause])} value={count} />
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
  const m = useMessages()
  return (
    <Group label={m.world.resources}>
      <MeterRow
        label={m.world.foodOnMap}
        value={status.foodUnits}
        total={status.foodCapacity}
        max={food}
        low={food * 0.25}
        high={food * 0.5}
        optimum={food}
      />
      <MeterRow
        label={m.world.emptyBushes}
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
        <span key={key} className={`size-2 rounded-full ${filled ? 'bg-fg' : 'bg-line'}`} />
      ))}
    </span>
  )
}

/**
 * The name of a shelter. The number comes from the id, so it never changes when others are built.
 *
 * @param shelter - The shelter of the world summary.
 * @param names - Names by human id.
 * @param m - The language to write in.
 * @returns The number, with the builder's name when there is one.
 */
function shelterName({ id, builderId }: WorldSummary['shelters'][number], names: Props['names'], m: Messages): string {
  const title = m.world.shelterName(id.replace(/^shelter-/, ''))
  return builderId === null ? title : `${title} · ${m.world.shelterOwner(names[builderId] ?? builderId)}`
}

type SheltersProps = Pick<Props, 'names' | 'onFocusShelter'> & { shelters: WorldSummary['shelters'] }

/**
 * One button per shelter with who rests inside; it sends the camera there.
 *
 * @param props - The shelters, the names and the focus handler.
 * @returns The shelters group.
 */
function SheltersGroup({ shelters, names, onFocusShelter }: Readonly<SheltersProps>) {
  const m = useMessages()
  if (shelters.length === 0) return null
  return (
    <Group label={m.world.shelters}>
      {shelters.map((shelter) => (
        <button
          type="button"
          key={shelter.id}
          title={m.world.showOnMap}
          onClick={() => onFocusShelter(shelter.id)}
          className={`${CONTROL} block w-full space-y-1 rounded-md px-1 text-left hover:bg-button`}
        >
          <span className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere text-muted">{shelterName(shelter, names, m)}</span>
            <span className="shrink-0 tabular-nums">{`${shelter.inside} / ${shelter.capacity}`}</span>
          </span>
          <ShelterDots inside={shelter.inside} capacity={shelter.capacity} />
        </button>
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
export function WorldStatus({ tick, status, names, onFocusShelter, communities, onFocusGroup }: Readonly<Props>) {
  const m = useMessages()
  return (
    <div className="min-w-0">
      <SummaryCard tick={tick} population={status.population} />
      {status.everLived > 0 && <PopulationGroup status={status} />}
      <ResourcesGroup status={status} />
      {status.wolves !== undefined && (
        <Group label={m.world.animals}>
          <Stat label={m.world.wolves} value={status.wolves} />
        </Group>
      )}
      {communities && onFocusGroup && <GroupsGroup communities={communities} names={names} onFocusGroup={onFocusGroup} />}
      <SheltersGroup shelters={status.shelters} names={names} onFocusShelter={onFocusShelter} />
    </div>
  )
}
