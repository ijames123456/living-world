import { Crosshair } from 'lucide-react'
import { type KeyboardEvent, type ReactNode } from 'react'
import type { HumanView } from '../app/store'
import { actsLike } from '../simulation/selectors'
import type { Experience, LifeRecord, NeedKind, Traits } from '../simulation/engine/types'
import {
  ACTIVITY_LABELS,
  ARCHETYPE_LABELS,
  CAUSE_LABELS,
  DISCOVERY_LABELS,
  isTreeId,
  NEED_LABELS,
  SEX_LABELS,
  TRAIT_LABELS,
} from './labels'
import { isAlarmed } from '../shared/utils/alarm'
import { Group } from './Group'
import { Stat } from './Stat'
import { BUTTON, GROUP, TOGGLE } from './styles'
import { ageInDays, formatLastAttack, formatTime } from './time'
import { watchList } from './watchList'
import { WatchSection } from './WatchSection'

const RECENT_EXPERIENCES = 10

interface Props {
  humans: HumanView[]
  records: Readonly<Record<string, LifeRecord>>
  names: Readonly<Record<string, string>>
  hpMax: number
  /** Ticks of alarm after a wolf bite; absent without wolves. */
  alarmTicks?: number
  selectedId: string | null
  /** Current world tick, for ages. */
  tick: number
  onSelect: (id: string) => void
  following: boolean
  onFollow: (following: boolean) => void
  /** Owned by the caller, so the tab survives closing the panel. */
  tab: TabId
  onTab: (tab: TabId) => void
}

export type TabId = 'needs' | 'knowledge' | 'personality' | 'relationships' | 'experiences'

const TABS: { id: TabId; label: string }[] = [
  { id: 'needs', label: 'ต้องการ' },
  { id: 'knowledge', label: 'ความรู้' },
  { id: 'personality', label: 'บุคลิก' },
  { id: 'relationships', label: 'สัมพันธ์' },
  { id: 'experiences', label: 'ประสบการณ์' },
]

/** Arrow keys, Home and End move between tabs (WAI-ARIA tabs, automatic activation). */
function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, tab: TabId, onTab: (tab: TabId) => void) {
  const index = TABS.findIndex(({ id }) => id === tab)
  let next: number
  switch (event.key) {
    case 'ArrowRight':
      next = (index + 1) % TABS.length
      break
    case 'ArrowLeft':
      next = (index - 1 + TABS.length) % TABS.length
      break
    case 'Home':
      next = 0
      break
    case 'End':
      next = TABS.length - 1
      break
    default:
      return
  }
  event.preventDefault()
  const id = TABS[next]?.id
  if (!id) return
  onTab(id)
  event.currentTarget.closest('[role="tablist"]')?.querySelector<HTMLElement>(`#human-tab-${id}`)?.focus()
}

// A native <meter> (S6819); the fill colour is set through its vendor pseudo-elements.
const METER_BASE =
  'block h-2 w-full appearance-none overflow-hidden rounded bg-slate-700 [&::-webkit-meter-bar]:h-2 [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-none [&::-webkit-meter-bar]:bg-slate-700'
const METER_OK =
  '[&::-webkit-meter-optimum-value]:bg-emerald-500 [&::-webkit-meter-suboptimum-value]:bg-emerald-500 [&::-webkit-meter-even-less-good-value]:bg-emerald-500 [&::-moz-meter-bar]:bg-emerald-500'
const METER_CRITICAL =
  '[&::-webkit-meter-optimum-value]:bg-rose-400 [&::-webkit-meter-suboptimum-value]:bg-rose-400 [&::-webkit-meter-even-less-good-value]:bg-rose-400 [&::-moz-meter-bar]:bg-rose-400'

/** Body of the Human Inspector panel. */
export function HumanInspector({ humans, records, names, hpMax, alarmTicks, selectedId, tick, onSelect, following, onFollow, tab, onTab }: Readonly<Props>) {
  const selected = humans.find((human) => human.id === selectedId)
  const record = selectedId === null ? undefined : records[selectedId]
  const departed = record?.diedTick === null ? undefined : record
  return (
    <div>
      <WatchSection entries={watchList({ humans, tick, alarmTicks, hpMax })} onSelect={onSelect} onFollow={onFollow} />
      <HumanPicker humans={humans} selected={selected} onSelect={onSelect} following={following} onFollow={onFollow} />
      {selected && <Details human={selected} tick={tick} names={names} hpMax={hpMax} alarmTicks={alarmTicks} tab={tab} onTab={onTab} />}
      {!selected && departed && <Departed record={departed} names={names} />}
      {!selected && !departed && (
        <p className="mb-0 mt-3 text-slate-400">เลือกตัวละครจากปุ่มด้านบนหรือคลิกบนแผนที่</p>
      )}
    </div>
  )
}

interface DetailsProps {
  human: HumanView
  tick: number
  hpMax: number
  alarmTicks?: number
  names: Readonly<Record<string, string>>
  tab: TabId
  onTab: (tab: TabId) => void
}

type PickerProps = Pick<Props, 'humans' | 'onSelect' | 'following' | 'onFollow'> & { selected: HumanView | undefined }

/**
 * One button per human and the full width follow camera button.
 *
 * @param props - The humans, the selected one, and the select and follow handlers.
 * @returns The buttons.
 */
function HumanPicker({ humans, selected, onSelect, following, onFollow }: Readonly<PickerProps>) {
  return (
    <div className="flex flex-wrap gap-0.5">
      {humans.map((human) => (
        <button
          type="button"
          key={human.id}
          aria-pressed={human.id === selected?.id}
          onClick={() => onSelect(human.id)}
          className={`${TOGGLE} min-w-11 rounded-md px-3`}
        >
          {human.identity.name}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={following}
        disabled={!selected}
        onClick={() => onFollow(!following)}
        className={`${BUTTON} flex w-full items-center justify-center gap-1 rounded-md px-3 enabled:hover:bg-slate-600 aria-pressed:bg-sky-700 aria-pressed:font-semibold aria-pressed:enabled:hover:bg-sky-700`}
      >
        <Crosshair size={14} aria-hidden />
        ตามกล้อง
      </button>
    </div>
  )
}

/**
 * The identity card of a human: avatar, name, archetype, sex, age, generation and parents.
 *
 * @param props - The human, the current tick and the names.
 * @returns The card.
 */
function IdentityCard({ human, tick, names }: Readonly<Pick<DetailsProps, 'human' | 'tick' | 'names'>>) {
  const { life } = human
  return (
    <section aria-label="สรุปตัวละคร" className="mt-3 flex items-center gap-3 rounded-xl bg-slate-800 p-3">
      <span
        aria-hidden
        className={`flex size-12 shrink-0 items-center justify-center rounded-full bg-emerald-700 ${human.identity.name.length > 2 ? 'text-sm' : 'text-xl'} font-bold`}
      >
        {human.identity.name}
      </span>
      <div className="min-w-0">
        <h3 className="m-0 text-xl font-bold">{human.identity.name}</h3>
        <p className="m-0 text-slate-300">
          {ARCHETYPE_LABELS[human.identity.archetype]}
          {life && ` · เพศ${SEX_LABELS[life.sex]}`}
        </p>
        {life && (
          <p className="m-0 text-slate-300">
            อายุ {ageInDays(life.bornTick, tick)} วัน · รุ่นที่ {life.generation}
          </p>
        )}
        {life?.motherId && life.fatherId && (
          <p className="m-0 text-slate-300">
            แม่ {nameIn(names, life.motherId)} · พ่อ {nameIn(names, life.fatherId)}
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
  const walking = activity.path.length > 0 && activity.kind !== 'explore'
  return (
    <Stat
      label="กำลังทำ"
      value={
        <>
          {ACTIVITY_LABELS[activity.kind]}
          {walking && ' (กำลังเดินไป)'}
          {activity.reason === 'priority' && (
            <span className="ml-2 rounded-full bg-amber-700 px-2 py-0.5 text-xs font-semibold">เร่งด่วน</span>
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
function Summary({ human, tick, names, alarmTicks }: Readonly<Pick<DetailsProps, 'human' | 'tick' | 'names' | 'alarmTicks'>>) {
  return (
    <>
      <IdentityCard human={human} tick={tick} names={names} />
      <WolfAttack attackedTick={human.life?.lastAttackedTick} tick={tick} alarmTicks={alarmTicks} />
      <div className={GROUP}>
        <ActivityRow activity={human.activity} />
        <Stat label="อาหารในกระเป๋า" value={human.inventory.food} />
        <Stat label="ไม้ในกระเป๋า" value={human.inventory.wood} />
      </div>
    </>
  )
}

/**
 * The tab buttons of the inspector, with keyboard movement between them.
 *
 * @param props - The open tab and the tab change handler.
 * @returns The tab list.
 */
function InspectorTabList({ tab, onTab }: Readonly<{ tab: TabId; onTab: (tab: TabId) => void }>) {
  return (
    <div
      role="tablist"
      aria-label="ข้อมูลตัวละคร"
      className="sticky top-0 z-10 -mx-3 mt-3 flex flex-wrap gap-0.5 border-b border-slate-700 bg-slate-900 px-3 pb-2 pt-1"
    >
      {TABS.map(({ id, label }) => (
        <button
          type="button"
          role="tab"
          key={id}
          id={`human-tab-${id}`}
          aria-selected={tab === id}
          tabIndex={tab === id ? 0 : -1}
          aria-controls="human-tabpanel"
          onClick={() => onTab(id)}
          onKeyDown={(event) => onTabKeyDown(event, tab, onTab)}
          className={`${BUTTON} flex-auto rounded-md px-1 whitespace-nowrap aria-selected:bg-emerald-700 aria-selected:font-semibold aria-[selected=false]:hover:bg-slate-600`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * The details of the selected human: summary, tab list and the open tab.
 *
 * @param props - The human, the world tick, the names, the limits and the tab state.
 * @returns The details block.
 */
function Details({ human, tick, names, hpMax, alarmTicks, tab, onTab }: Readonly<DetailsProps>) {
  return (
    <>
      <Summary human={human} tick={tick} names={names} alarmTicks={alarmTicks} />
      <InspectorTabList tab={tab} onTab={onTab} />
      <div role="tabpanel" id="human-tabpanel" aria-labelledby={`human-tab-${tab}`} className="mt-2">
        {tabContent(tab, human, names, hpMax)}
      </div>
    </>
  )
}

/** Last wolf bite and whether the human is alarmed now; nothing if it was never bitten. */
function WolfAttack({
  attackedTick,
  tick,
  alarmTicks,
}: Readonly<{ attackedTick?: number; tick: number; alarmTicks?: number }>) {
  const label = formatLastAttack(attackedTick, tick)
  if (label === null) return null
  const alarm = isAlarmed(attackedTick, tick, alarmTicks)
  return (
    <p className={`m-0 mt-2 rounded-lg border px-3 py-2 ${alarm ? 'border-rose-500 bg-rose-950 text-rose-300' : 'border-slate-700 text-slate-300'}`}>
      {label}
      {alarm && ' · ตื่นตัวระวังหมาป่า'}
    </p>
  )
}

/**
 * The content of the open inspector tab.
 *
 * @param tab - The open tab.
 * @param human - The selected human.
 * @param names - The names by human id.
 * @param hpMax - The most HP a human can have.
 * @returns The tab content.
 */
function tabContent(tab: TabId, human: HumanView, names: Readonly<Record<string, string>>, hpMax: number): ReactNode {
  switch (tab) {
    case 'needs':
      return <Needs human={human} hpMax={hpMax} />
    case 'knowledge':
      return <Knowledge knowledge={human.knowledge} heard={human.heard} />
    case 'personality':
      return <Personality human={human} />
    case 'relationships':
      return <Relationships relationships={human.relationships} />
    case 'experiences':
      return <Experiences experiences={human.experiences} names={names} />
  }
}

/**
 * The facts a human heard from others, with the source, the time and how sure it is.
 *
 * @param props - The heard facts.
 * @returns The list, or a note when nothing was heard.
 */
function HeardFacts({ heard }: Readonly<{ heard: HumanView['heard'] }>) {
  if (heard.length === 0) return <p className="m-0 text-slate-400">ยังไม่เคยได้ยินอะไร</p>
  return heard.map((fact) => (
    <Stat
      key={fact.key}
      label={
        <>
          {DISCOVERY_LABELS[fact.kind]} จาก {fact.fromName}{' '}
          <time className="text-xs text-slate-400">{formatTime(fact.heardTick)}</time>
        </>
      }
      value={`${Math.round(fact.confidence * 100)}%`}
    />
  ))
}

/**
 * The Knowledge tab: what the human knows of the map, and what it heard.
 *
 * @param props - The knowledge summary and the heard facts.
 * @returns The tab content.
 */
function Knowledge({
  knowledge,
  heard,
}: Readonly<{
  knowledge: HumanView['knowledge']
  heard: HumanView['heard']
}>) {
  /**
   * Says whether the human knows of something.
   *
   * @param value - True when it is known.
   * @returns The Thai label.
   */
  const knows = (value: boolean) => (value ? 'รู้แล้ว' : 'ยังไม่รู้')
  return (
    <div className="space-y-1">
      <Stat label="สำรวจแผนที่แล้ว" value={`${Math.floor(knowledge.explored * 100)}%`} />
      <Stat label="แหล่งน้ำ" value={knows(knowledge.water)} />
      <Stat label="ที่พักที่รู้จัก" value={knowledge.shelters} />
      <Stat label="พุ่มอาหารที่รู้จัก" value={knowledge.food} />
      <Group label="ได้ยินมา">
        <HeardFacts heard={heard} />
      </Group>
    </div>
  )
}

/**
 * Visible "critical" text, so colour is not the only signal.
 * @returns The badge.
 */
function CriticalBadge() {
  return <span className="ml-1 rounded bg-rose-950 px-1 text-xs font-semibold text-rose-300">วิกฤต</span>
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
      <meter aria-label={label} min={0} max={max} value={value} className={`${METER_BASE} ${critical ? METER_CRITICAL : METER_OK}`} />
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
  const hp = Math.max(0, Math.ceil(life.hp))
  return <MeterRow label="พลังชีวิต" value={hp} max={max} critical={hp < max * 0.3} />
}

/**
 * The Needs tab: health when the human has a life, then one meter per need, red when critical.
 *
 * @param props - The human and the maximum HP.
 * @returns The tab content.
 */
function Needs({ human, hpMax }: Readonly<{ human: HumanView; hpMax: number }>) {
  return (
    <div className="space-y-1">
      {human.life && <Health life={human.life} max={hpMax} />}
      {(Object.keys(NEED_LABELS) as NeedKind[]).map((need) => (
        <MeterRow
          key={need}
          label={NEED_LABELS[need]}
          value={Math.floor(human.needs[need])}
          max={100}
          critical={human.status.critical.includes(need)}
        />
      ))}
    </div>
  )
}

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
function Personality({ human }: Readonly<{ human: HumanView }>) {
  const { personality, innate } = human
  const like = actsLike(human)
  return (
    <div className="space-y-1">
      {like && <p className="m-0 text-slate-300">ตอนนี้ทำตัวคล้าย {ARCHETYPE_LABELS[like]}</p>}
      {(Object.keys(TRAIT_LABELS) as (keyof Traits)[]).map((trait) => (
        <Stat key={trait} label={TRAIT_LABELS[trait]} value={traitText(personality[trait], innate?.[trait])} />
      ))}
    </div>
  )
}

/**
 * The Relationships tab: affinity, familiarity and last contact for each human met.
 *
 * @param props - The relationships of the human.
 * @returns The tab content, or a note when nobody was met.
 */
function Relationships({ relationships }: Readonly<{ relationships: HumanView['relationships'] }>) {
  return (
    <>
      {relationships.length === 0 ? (
        <p className="m-0 text-slate-400">ยังไม่เคยพบใคร</p>
      ) : (
        <ul className="m-0 list-none space-y-1 p-0 wrap-anywhere">
          {relationships.map((relationship) => (
            <li key={relationship.humanId} className="rounded-lg bg-slate-800 px-2 py-1.5">
              <strong>{relationship.name}</strong>
              <dl className="m-0 mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                <dt>ความชอบ (-100 ถึง 100)</dt>
                <dd className="m-0 text-right">{formatSigned(Math.round(relationship.affinity))}</dd>
                <dt>ความคุ้นเคย (0 ถึง 100)</dt>
                <dd className="m-0 text-right">{Math.round(relationship.familiarity)}</dd>
                <dt>ติดต่อกันล่าสุด</dt>
                <dd className="m-0 text-right">
                  {relationship.lastInteractionTick === null
                    ? 'ยังไม่เคย'
                    : formatTime(relationship.lastInteractionTick)}
                </dd>
                <dt>เห็นล่าสุด</dt>
                <dd className="m-0 text-right">{formatTime(relationship.lastSeenTick)}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/**
 * Experiences have no id. Key = content + count of identical earlier ones,
 * counted over the full list so the key survives new items at the end.
 */
function keyExperiences(experiences: Experience[]): { key: string; experience: Experience }[] {
  const seen = new Map<string, number>()
  return experiences.map((experience) => {
    const content = JSON.stringify(experience)
    const count = seen.get(content) ?? 0
    seen.set(content, count + 1)
    return { key: `${content}#${count}`, experience }
  })
}

/**
 * The Experiences tab: the most recent experiences, newest first.
 *
 * @param props - The experiences, oldest first, and the names by human id.
 * @returns The tab content, or a note when there are none.
 */
function Experiences({
  experiences,
  names,
}: Readonly<{ experiences: Experience[]; names: Readonly<Record<string, string>> }>) {
  const recent = keyExperiences(experiences).slice(-RECENT_EXPERIENCES).reverse()
  const nameOf = (id: string) => names[id] ?? id
  return (
    <>
      {recent.length === 0 ? (
        <p className="m-0 text-slate-400">ยังไม่มีประสบการณ์</p>
      ) : (
        <ol className="m-0 list-none space-y-1 p-0 wrap-anywhere">
          {recent.map(({ key, experience }) => (
            <li key={key} className="grid grid-cols-[5.5rem_1fr] items-start gap-2 rounded-lg bg-slate-800 px-2 py-1.5">
              <time className="pt-0.5 text-xs whitespace-nowrap tabular-nums text-slate-400">{formatTime(experience.tick)}</time>
              <div>{describeExperience(experience, nameOf)}</div>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

type ExperienceOf<T extends Experience['type']> = Extract<Experience, { type: T }>
type ExperienceNameOf = (id: string) => string

const PERSONAL_EXPERIENCES = [
  'discovered',
  'ate',
  'drank',
  'found_empty',
  'hunted',
  'attacked',
  'heard',
  'heard_confirmed',
  'heard_wrong',
] as const satisfies readonly Experience['type'][]
type PersonalExperience = ExperienceOf<(typeof PERSONAL_EXPERIENCES)[number]>
const PERSONAL_SET: ReadonlySet<Experience['type']> = new Set(PERSONAL_EXPERIENCES)

/**
 * Tells whether an experience is about the human itself or hearsay: finds, meals, hunts, bites, things heard.
 *
 * @param experience - The experience to test.
 * @returns True for a personal experience.
 */
function isPersonalExperience(experience: Experience): experience is PersonalExperience {
  return PERSONAL_SET.has(experience.type)
}

/**
 * Describes an experience that is about the human itself or about hearsay.
 * No default case: a new Experience type must fail the typecheck here or in `describeSocialExperience`.
 *
 * @param experience - The personal experience.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describePersonalExperience(experience: PersonalExperience, nameOf: ExperienceNameOf): string {
  switch (experience.type) {
    case 'discovered':
      return `ค้นพบ${DISCOVERY_LABELS[experience.what]}`
    case 'ate':
      return 'กินอาหาร'
    case 'drank':
      return 'ดื่มน้ำ'
    case 'found_empty':
      return isTreeId(experience.placeId) ? 'พบว่าต้นไม้หมดไม้' : 'พบว่าพุ่มอาหารหมด'
    case 'hunted':
      return 'ล่ากวางได้'
    case 'attacked':
      return 'ถูกหมาป่าโจมตี'
    case 'heard':
      return `ได้ยินจาก ${nameOf(experience.fromId)} ว่ามี${DISCOVERY_LABELS[experience.what]}`
    case 'heard_confirmed':
      return `พบ${DISCOVERY_LABELS[experience.what]}ตามที่ ${nameOf(experience.fromId)} บอก`
    case 'heard_wrong':
      return `ไม่พบ${DISCOVERY_LABELS[experience.what]}ตามที่ ${nameOf(experience.fromId)} บอก`
  }
}

/**
 * Describes an experience with another human: talks, food, shelter requests, a child.
 * No default case: a new Experience type must fail the typecheck here.
 *
 * @param experience - An experience that is not personal.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeSocialExperience(experience: Exclude<Experience, PersonalExperience>, nameOf: ExperienceNameOf): string {
  switch (experience.type) {
    case 'conversed':
      return `คุยกับ ${nameOf(experience.withId)} (ความชอบ ${formatSigned(experience.affinityChange)})`
    case 'declined':
      return `ปฏิเสธการคุยกับ ${nameOf(experience.withId)}`
    case 'was_declined':
      return `ถูก ${nameOf(experience.withId)} ปฏิเสธการคุย`
    case 'gave_food':
      return `ให้อาหารแก่ ${nameOf(experience.withId)}`
    case 'received_food':
      return `ได้รับอาหารจาก ${nameOf(experience.withId)}`
    case 'granted_shelter':
      return `อนุญาตให้ ${nameOf(experience.withId)} เข้าพักที่พัก`
    case 'was_granted_shelter':
      return `ได้รับอนุญาตจาก ${nameOf(experience.withId)} ให้เข้าพักที่พัก`
    case 'refused_shelter':
      return `ปฏิเสธไม่ให้ ${nameOf(experience.withId)} เข้าพักที่พัก`
    case 'was_refused_shelter':
      return `ถูก ${nameOf(experience.withId)} ปฏิเสธไม่ให้เข้าพักที่พัก`
    case 'child_born':
      return `มีลูก ชื่อ ${nameOf(experience.withId)}`
  }
}

/**
 * The Thai sentence for an experience, by handing it to the group that knows it.
 *
 * @param experience - The experience to describe.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeExperience(experience: Experience, nameOf: ExperienceNameOf): string {
  if (isPersonalExperience(experience)) return describePersonalExperience(experience, nameOf)
  return describeSocialExperience(experience, nameOf)
}

/**
 * Looks up a name, falling back to the id.
 *
 * @param names - The names by human id.
 * @param id - The human id.
 * @returns The name, or the id when unknown.
 */
function nameIn(names: Readonly<Record<string, string>>, id: string): string {
  return names[id] ?? id
}

/** What is left of a human who died: the record only. */
function Departed({
  record,
  names,
}: Readonly<{ record: LifeRecord; names: Readonly<Record<string, string>> }>) {
  return (
    <>
      <h3 className="mb-0 mt-3 text-base font-semibold">{record.name} (ตายแล้ว)</h3>
      <p className="m-0 text-slate-300">{ARCHETYPE_LABELS[record.archetype]}</p>
      <p className="m-0 text-slate-300">
        เพศ{SEX_LABELS[record.sex]} · รุ่นที่ {record.generation}
      </p>
      {record.motherId && record.fatherId && (
        <p className="m-0 text-slate-300">
          แม่ {nameIn(names, record.motherId)} · พ่อ {nameIn(names, record.fatherId)}
        </p>
      )}
      <p className="m-0">
        {formatTime(record.diedTick ?? 0)}: {record.cause ? CAUSE_LABELS[record.cause] : 'ตาย'} อายุ{' '}
        {ageInDays(record.bornTick, record.diedTick ?? 0)} วัน
      </p>
    </>
  )
}

/**
 * Formats a number rounded, with a plus sign when positive.
 *
 * @param value - The number to format.
 * @returns For example `+3`, `0` or `-2`.
 */
function formatSigned(value: number): string {
  const rounded = Math.round(value)
  return rounded > 0 ? `+${rounded}` : String(rounded)
}
