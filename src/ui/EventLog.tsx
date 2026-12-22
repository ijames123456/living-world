import type { LoggedEvent } from '../app/store'
import type { SimEvent } from '../simulation/engine/types'
import { CAUSE_LABELS, DISCOVERY_LABELS, isTreeId, NEED_LABELS, TRAIT_LABELS } from './labels'
import { formatTime } from './time'

interface Props {
  /** Oldest first. */
  events: readonly LoggedEvent[]
  names: Readonly<Record<string, string>>
}

type EventOf<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>
type NameOf = (id: string | undefined) => string

const BODY_TYPES = new Set<SimEvent['type']>([
  'human.need_critical',
  'human.discovered',
  'human.ate',
  'human.drank',
  'human.rested',
  'human.found_empty',
])
type BodyEvent = EventOf<
  'human.need_critical' | 'human.discovered' | 'human.ate' | 'human.drank' | 'human.rested' | 'human.found_empty'
>

const SOCIAL_TYPES = new Set<SimEvent['type']>([
  'human.met',
  'human.invited',
  'human.declined',
  'human.conversation_started',
  'human.shared_knowledge',
  'human.confirmed_knowledge',
  'human.conversed',
  'human.shared_food',
  'human.shelter_granted',
  'human.shelter_refused',
  'human.shelter_turned_away',
])
type SocialEvent = EventOf<
  | 'human.met'
  | 'human.invited'
  | 'human.declined'
  | 'human.conversation_started'
  | 'human.shared_knowledge'
  | 'human.confirmed_knowledge'
  | 'human.conversed'
  | 'human.shared_food'
  | 'human.shelter_granted'
  | 'human.shelter_refused'
  | 'human.shelter_turned_away'
>

type CreatorEvent = Extract<SimEvent, { type: `creator.${string}` }>

/**
 * Tells whether an event is about the body of one human: needs, discoveries, eating, drinking, rest.
 *
 * @param event - The event to test.
 * @returns True for a body event.
 */
function isBodyEvent(event: SimEvent): event is BodyEvent {
  return BODY_TYPES.has(event.type)
}

/**
 * Tells whether an event is between two humans: meeting, talking, sharing, shelter requests.
 *
 * @param event - The event to test.
 * @returns True for a social event.
 */
function isSocialEvent(event: SimEvent): event is SocialEvent {
  return SOCIAL_TYPES.has(event.type)
}

/**
 * Tells whether an event is the Creator's doing.
 *
 * @param event - The event to test.
 * @returns True for a Creator event.
 */
function isCreatorEvent(event: SimEvent): event is CreatorEvent {
  return event.type.startsWith('creator.')
}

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

/**
 * Body of the Event Log panel, newest first.
 *
 * @param props - The events, oldest first, and the names by human id.
 * @returns The event list, or a note when there are none.
 */
export function EventLog({ events, names }: Readonly<Props>) {
  const nameOf = (id: string | undefined = '') => names[id] ?? id

  if (events.length === 0) return <p className="m-0 text-slate-400">ยังไม่มีเหตุการณ์</p>
  return (
    <ol className="m-0 list-none space-y-1 p-0 wrap-anywhere">
      {events.toReversed().map((event) => (
        <li key={event.id}>
          <time className="text-xs text-slate-400">{formatTime(event.tick)}</time>{' '}
          {describe(event, nameOf)}
        </li>
      ))}
    </ol>
  )
}
