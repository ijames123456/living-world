import type { HumanView, LoggedEvent } from '../app/store'
import type { SimEvent } from '../simulation/engine/types'
import './eventLog.css'
import { DISCOVERY_LABELS, NEED_LABELS } from './labels'
import { formatTime } from './time'

interface Props {
  /** Oldest first. */
  events: readonly LoggedEvent[]
  humans: HumanView[]
}

/** No default case: a missing event type fails typecheck. */
function describe(event: SimEvent, nameOf: (id: string | undefined) => string): string {
  // actors[0] does the verb, actors[1] is the other human.
  const self = nameOf(event.actors[0])
  const other = nameOf(event.actors[1])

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
      return `${self} พบว่าพุ่มอาหารไม่มีอาหารเหลือ`
    case 'human.met':
      return `${self} ได้พบกับ ${other}`
    case 'human.invited':
      return `${self} ชวน ${other} คุย`
    case 'human.declined':
      return `${self} ปฏิเสธคำชวนคุยของ ${other}`
    case 'human.conversation_started':
      return `${self} เริ่มสนทนากับ ${other}`
    case 'human.conversed': {
      const { ticks, completed } = event.data
      const ending = completed ? '' : ' ก่อนถูกขัดจังหวะ'
      return `${self} สนทนากับ ${other} ${ticks} นาที${ending}`
    }
  }
}

export function EventLog({ events, humans }: Props) {
  const names = new Map(humans.map((human) => [human.id, human.identity.name]))
  const nameOf = (id: string | undefined = '') => names.get(id) ?? id

  return (
    <section className="event-log">
      <h2>บันทึกเหตุการณ์</h2>
      {events.length === 0 ? (
        <p>ยังไม่มีเหตุการณ์</p>
      ) : (
        <ol>
          {events.toReversed().map((event) => (
            <li key={event.id}>
              <time>{formatTime(event.tick)}</time> {describe(event, nameOf)}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
