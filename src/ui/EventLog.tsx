import { HeartPulse, Sparkles, Sprout, TriangleAlert, Users, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { LoggedEvent } from '../app/store'
import type { SimEvent } from '../simulation/engine/types'
import {
  EVENT_GROUPS,
  filterEvents,
  groupOf,
  involves,
  isBodyEvent,
  isCreatorEvent,
  isSevere,
  isSocialEvent,
  type BodyEvent,
  type CreatorEvent,
  type EventGroup,
  type SocialEvent,
} from './eventGroups'
import { CAUSE_LABELS, DISCOVERY_LABELS, isTreeId, NEED_LABELS, TRAIT_LABELS } from './labels'
import { formatTime } from './time'

interface Props {
  /** Oldest first. */
  events: readonly LoggedEvent[]
  names: Readonly<Record<string, string>>
  /** The human selected in the Inspector; its events are highlighted. */
  selectedId?: string | null
}

type NameOf = (id: string | undefined) => string

/**
 * Describes an event about one human's body. No default case: a missing type fails typecheck.
 *
 * @param event - The body event.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeBody(event: BodyEvent, nameOf: NameOf): string {
  const self = nameOf(event.actors[0])
  switch (event.type) {
    case 'human.need_critical':
      return `${self} อยู่ในภาวะวิกฤต: ${NEED_LABELS[event.data.need]}`
    case 'human.discovered':
      return `${self} ค้นพบ${DISCOVERY_LABELS[event.data.what]}`
    case 'human.ate':
      return `${self} กินอาหาร (${NEED_LABELS.hunger} ${Math.round(event.data.hunger)})`
    case 'human.drank':
      return `${self} ดื่มน้ำ (${NEED_LABELS.thirst} ${Math.round(event.data.thirst)})`
    case 'human.rested':
      return `${self} พักผ่อนเสร็จแล้ว (${event.data.sheltered ? 'ในที่พัก' : 'นอกที่พัก'})`
    case 'human.found_empty':
      return isTreeId(event.data.placeId) ? `${self} พบว่าต้นไม้ไม่มีไม้เหลือ` : `${self} พบว่าพุ่มอาหารไม่มีอาหารเหลือ`
  }
}

/**
 * Describes an event between two humans. actors[0] does the verb, actors[1] is the other human.
 * No default case: a missing type fails typecheck.
 *
 * @param event - The social event.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeSocial(event: SocialEvent, nameOf: NameOf): string {
  const self = nameOf(event.actors[0])
  const other = nameOf(event.actors[1])
  switch (event.type) {
    case 'human.met':
      return `${self} ได้พบกับ ${other}`
    case 'human.invited':
      return `${self} ชวน ${other} คุย`
    case 'human.declined':
      return `${self} ปฏิเสธคำชวนคุยของ ${other}`
    case 'human.conversation_started':
      return `${self} เริ่มสนทนากับ ${other}`
    case 'human.shared_knowledge':
      return `${self} บอก ${other} เรื่อง${DISCOVERY_LABELS[event.data.what]}`
    case 'human.confirmed_knowledge':
      return `${self} พบ${DISCOVERY_LABELS[event.data.what]}ตามที่ ${other} บอก`
    case 'human.conversed': {
      const { ticks, completed } = event.data
      const ending = completed ? '' : ' ก่อนถูกขัดจังหวะ'
      return `${self} สนทนากับ ${other} ${ticks} นาที${ending}`
    }
    case 'human.shared_food':
      return `${self} ให้อาหารแก่ ${other}`
    case 'human.shelter_granted':
      return `${self} อนุญาตให้ ${other} เข้าพักที่พัก`
    case 'human.shelter_refused':
      return `${self} ปฏิเสธไม่ให้ ${other} เข้าพักที่พัก`
    case 'human.shelter_turned_away':
      return `${self} เข้าที่พักไม่ได้เพราะเต็ม`
  }
}

/**
 * Describes what the Creator did. No default case: a missing type fails typecheck.
 *
 * @param event - The Creator event.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeCreator(event: CreatorEvent, nameOf: NameOf): string {
  const self = nameOf(event.actors[0])
  switch (event.type) {
    case 'creator.food_placed':
      return `ผู้สร้างวางพุ่มอาหารที่ (${event.data.pos.x}, ${event.data.pos.y})`
    case 'creator.food_set':
      return `ผู้สร้างเปลี่ยนอาหารในพุ่มจาก ${event.data.from} เป็น ${event.data.to}`
    case 'creator.human_moved':
      return `ผู้สร้างย้าย ${self} ไปที่ (${event.data.to.x}, ${event.data.to.y})`
    case 'creator.need_set':
      return `ผู้สร้างตั้ง${NEED_LABELS[event.data.need]}ของ ${self} เป็น ${event.data.to}`
    case 'creator.human_added':
      return `ผู้สร้างเพิ่ม ${self} ที่ (${event.data.pos.x}, ${event.data.pos.y})`
    case 'creator.human_removed':
      return `ผู้สร้างนำ ${self} ออกจากโลก`
    case 'creator.trait_set':
      return `ผู้สร้างตั้ง${TRAIT_LABELS[event.data.trait]}ของ ${self} เป็น ${event.data.to}`
  }
}

/**
 * Describes the remaining events: hunting, wolf attacks, births, deaths, extinction, new shelters.
 * No default case: a new event type must be placed in a group or fail typecheck here.
 *
 * @param event - An event that is not a body, social or Creator event.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describeLife(event: Exclude<SimEvent, BodyEvent | SocialEvent | CreatorEvent>, nameOf: NameOf): string {
  const self = nameOf(event.actors[0])
  switch (event.type) {
    case 'human.hunted':
      return `${self} ล่ากวางได้`
    case 'human.attacked':
      return `${self} ถูกหมาป่าโจมตี เหลือพลังชีวิต ${Math.max(0, Math.round(event.data.hp))}`
    case 'human.born':
      return `${self} เกิดแล้ว (แม่ ${nameOf(event.actors[1])}, พ่อ ${nameOf(event.actors[2])})`
    case 'human.died':
      return `${self} เสียชีวิตเพราะ${CAUSE_LABELS[event.data.cause]} อายุ ${event.data.ageDays} วัน`
    case 'world.extinct':
      return 'ไม่มีผู้อยู่อาศัยเหลืออยู่แล้ว'
    case 'structure.built':
      return `${self} สร้างที่พักใหม่เสร็จแล้ว`
  }
}

/**
 * The Thai sentence for any event, by handing it to the group that knows it.
 *
 * @param event - The event to describe.
 * @param nameOf - Turns a human id into a name.
 * @returns The Thai sentence.
 */
function describe(event: SimEvent, nameOf: NameOf): string {
  if (isBodyEvent(event)) return describeBody(event, nameOf)
  if (isSocialEvent(event)) return describeSocial(event, nameOf)
  if (isCreatorEvent(event)) return describeCreator(event, nameOf)
  return describeLife(event, nameOf)
}

interface GroupStyle {
  label: string
  Icon: LucideIcon
  /** Icon chip colours. */
  chip: string
  /** Filter button colours when on. */
  on: string
}

const GROUP_STYLES: Readonly<Record<EventGroup, GroupStyle>> = {
  body: { label: 'ร่างกาย', Icon: HeartPulse, chip: 'bg-amber-900 text-amber-200', on: 'aria-pressed:bg-amber-700' },
  social: { label: 'สังคม', Icon: Users, chip: 'bg-sky-900 text-sky-200', on: 'aria-pressed:bg-sky-700' },
  life: { label: 'ชีวิต', Icon: Sprout, chip: 'bg-emerald-900 text-emerald-200', on: 'aria-pressed:bg-emerald-700' },
  creator: { label: 'ผู้สร้าง', Icon: Sparkles, chip: 'bg-violet-900 text-violet-200', on: 'aria-pressed:bg-violet-700' },
}

/**
 * The filter row: one toggle per group, all on by default.
 *
 * @param props - The groups that are on and the toggle handler.
 * @returns The row of buttons.
 */
function GroupFilter({ active, onToggle }: Readonly<{ active: ReadonlySet<EventGroup>; onToggle: (group: EventGroup) => void }>) {
  return (
    <fieldset aria-label="กรองเหตุการณ์ตามกลุ่ม" className="m-0 mb-2 flex min-w-0 flex-wrap gap-1 border-0 p-0">
      {EVENT_GROUPS.map((group) => {
        const { label, Icon, on } = GROUP_STYLES[group]
        return (
          <button
            type="button"
            key={group}
            aria-pressed={active.has(group)}
            onClick={() => onToggle(group)}
            className={`flex min-h-11 cursor-pointer items-center gap-1 rounded-md bg-slate-700 px-3 py-1 text-xs hover:bg-slate-600 aria-pressed:font-semibold focus-visible:outline-2 focus-visible:outline-sky-400 ${on}`}
          >
            <Icon size={14} aria-hidden />
            {label}
          </button>
        )
      })}
    </fieldset>
  )
}

/**
 * One event row: time column, group icon and the Thai sentence. Severe rows are rose and bold; rows of the selected human get a sky bar.
 *
 * @param props - The event, the name lookup and whether the selected human took part.
 * @returns The list item.
 */
function EventRow({ event, nameOf, mine }: Readonly<{ event: LoggedEvent; nameOf: NameOf; mine: boolean }>) {
  const severe = isSevere(event)
  const { label, Icon, chip } = GROUP_STYLES[groupOf(event)]
  const tone = severe ? 'bg-rose-950 font-semibold text-rose-200' : 'bg-slate-800 text-slate-100'
  const bar = mine ? 'border-sky-400' : 'border-transparent'
  return (
    <li className={`grid grid-cols-[5.5rem_auto_1fr] items-start gap-2 rounded-lg border-l-4 px-2 py-1.5 ${tone} ${bar}`}>
      <time className="whitespace-nowrap pt-0.5 text-xs font-normal tabular-nums text-slate-400">{formatTime(event.tick)}</time>
      <span className={`flex size-6 items-center justify-center rounded-full ${severe ? 'bg-rose-800 text-rose-100' : chip}`}>
        {severe ? <TriangleAlert size={14} aria-hidden /> : <Icon size={14} aria-hidden />}
        <span className="sr-only">{label}</span>
      </span>
      <span>
        {describe(event, nameOf)}
        {mine && <span className="ml-1 rounded bg-sky-900 px-1 text-xs font-semibold text-sky-200">เลือกอยู่</span>}
      </span>
    </li>
  )
}

/**
 * Flips one group in a set, returning a new set.
 *
 * @param groups - The groups that are on.
 * @param group - The group to flip.
 * @returns A new set with the group added or removed.
 */
function toggleGroup(groups: ReadonlySet<EventGroup>, group: EventGroup): Set<EventGroup> {
  const next = new Set(groups)
  if (next.has(group)) next.delete(group)
  else next.add(group)
  return next
}

/**
 * Body of the Event Log panel, newest first, with a group filter.
 *
 * @param props - The events, oldest first, the names by human id and the selected human.
 * @returns The filter row and the event list, or a note when there is nothing to show.
 */
export function EventLog({ events, names, selectedId = null }: Readonly<Props>) {
  const [active, setActive] = useState<ReadonlySet<EventGroup>>(() => new Set(EVENT_GROUPS))
  const nameOf = (id: string | undefined = '') => names[id] ?? id
  if (events.length === 0) return <p className="m-0 text-slate-400">ยังไม่มีเหตุการณ์</p>
  const shown = filterEvents(events, active).toReversed()
  return (
    <div>
      <GroupFilter active={active} onToggle={(group) => setActive((groups) => toggleGroup(groups, group))} />
      {shown.length === 0 && <p className="m-0 text-slate-400">ไม่มีเหตุการณ์ในกลุ่มที่เลือก</p>}
      <ol className="m-0 list-none space-y-1 p-0 wrap-anywhere">
        {shown.map((event) => (
          <EventRow key={event.id} event={event} nameOf={nameOf} mine={involves(event, selectedId)} />
        ))}
      </ol>
    </div>
  )
}
