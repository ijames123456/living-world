import type { HumanView } from '../app/store'
import type { Experience, NeedKind, Traits } from '../simulation/engine/types'
import {
  ACTIVITY_LABELS,
  ARCHETYPE_LABELS,
  DISCOVERY_LABELS,
  NEED_LABELS,
  TRAIT_LABELS,
} from './labels'
import { formatTime } from './time'
import './humanInspector.css'

const RECENT_EXPERIENCES = 10

interface Props {
  humans: HumanView[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function HumanInspector({ humans, selectedId, onSelect }: Props) {
  const selected = humans.find((human) => human.id === selectedId)
  return (
    <aside>
      <div className="people">
        {humans.map((human) => (
          <button
            key={human.id}
            aria-pressed={human.id === selectedId}
            onClick={() => onSelect(human.id)}
          >
            {human.identity.name}
          </button>
        ))}
      </div>
      {selected ? (
        <Details human={selected} humans={humans} />
      ) : (
        <p>เลือกตัวละครจากปุ่มด้านบนหรือคลิกบนแผนที่</p>
      )}
    </aside>
  )
}

function Details({ human, humans }: { human: HumanView; humans: HumanView[] }) {
  return (
    <>
      <h2>{human.identity.name}</h2>
      <p>{ARCHETYPE_LABELS[human.identity.archetype]}</p>
      <p>
        {ACTIVITY_LABELS[human.activity.kind]}
        {human.activity.path.length > 0 && human.activity.kind !== 'explore' && ' (กำลังเดินไป)'}
        {human.activity.reason === 'priority' && ' · เร่งด่วน'}
      </p>
      <p>อาหารในกระเป๋า: {human.inventory.food}</p>
      <h3>ความรู้</h3>
      <table>
        <tbody>
          <tr>
            <td>สำรวจแผนที่แล้ว</td>
            <td>{Math.floor(human.knowledge.explored * 100)}%</td>
          </tr>
          <tr>
            <td>แหล่งน้ำ</td>
            <td>{human.knowledge.water ? 'รู้แล้ว' : 'ยังไม่รู้'}</td>
          </tr>
          <tr>
            <td>ที่พัก</td>
            <td>{human.knowledge.shelter ? 'รู้แล้ว' : 'ยังไม่รู้'}</td>
          </tr>
          <tr>
            <td>พุ่มอาหารที่รู้จัก</td>
            <td>{human.knowledge.food}</td>
          </tr>
        </tbody>
      </table>
      <h3>ความต้องการ</h3>
      <table>
        <tbody>
          {(Object.keys(NEED_LABELS) as NeedKind[]).map((need) => (
            <tr key={need} className={human.status.critical.includes(need) ? 'critical' : ''}>
              <td>{NEED_LABELS[need]}</td>
              <td>
                <meter min={0} max={100} value={human.needs[need]} />
              </td>
              <td>{Math.floor(human.needs[need])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>บุคลิก</h3>
      <table>
        <tbody>
          {(Object.keys(TRAIT_LABELS) as (keyof Traits)[]).map((trait) => (
            <tr key={trait}>
              <td>{TRAIT_LABELS[trait]}</td>
              <td>{Math.round(human.personality[trait] * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Relationships relationships={human.relationships} />
      <Experiences experiences={human.experiences} humans={humans} />
    </>
  )
}

function Relationships({ relationships }: { relationships: HumanView['relationships'] }) {
  return (
    <>
      <h3>ความสัมพันธ์</h3>
      {relationships.length === 0 ? (
        <p className="inspector-empty">ยังไม่เคยพบใคร</p>
      ) : (
        <ul className="inspector-list">
          {relationships.map((relationship) => (
            <li key={relationship.humanId}>
              <strong>{relationship.name}</strong>
              <dl>
                <dt>ความชอบ (-100 ถึง 100)</dt>
                <dd>{formatSigned(Math.round(relationship.affinity))}</dd>
                <dt>ความคุ้นเคย (0 ถึง 100)</dt>
                <dd>{Math.round(relationship.familiarity)}</dd>
                <dt>ติดต่อกันล่าสุด</dt>
                <dd>
                  {relationship.lastInteractionTick === null
                    ? 'ยังไม่เคย'
                    : formatTime(relationship.lastInteractionTick)}
                </dd>
                <dt>เห็นล่าสุด</dt>
                <dd>{formatTime(relationship.lastSeenTick)}</dd>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Experiences({ experiences, humans }: { experiences: Experience[]; humans: HumanView[] }) {
  const recent = experiences.slice(-RECENT_EXPERIENCES).reverse()
  const nameOf = (id: string) => humans.find((human) => human.id === id)?.identity.name ?? id
  return (
    <>
      <h3>ประสบการณ์ล่าสุด</h3>
      {recent.length === 0 ? (
        <p className="inspector-empty">ยังไม่มีประสบการณ์</p>
      ) : (
        <ol className="inspector-list">
          {recent.map((experience, index) => (
            <li key={index}>
              <time>{formatTime(experience.tick)}</time>
              <div>{describeExperience(experience, nameOf)}</div>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

/** No default case: a new Experience type must fail the typecheck here. */
function describeExperience(experience: Experience, nameOf: (id: string) => string): string {
  switch (experience.type) {
    case 'discovered':
      return `ค้นพบ${DISCOVERY_LABELS[experience.what]}`
    case 'ate':
      return 'กินอาหาร'
    case 'drank':
      return 'ดื่มน้ำ'
    case 'found_empty':
      return 'พบว่าพุ่มอาหารหมด'
    case 'conversed':
      return `คุยกับ ${nameOf(experience.withId)} (ความชอบ ${formatSigned(experience.affinityChange)})`
    case 'declined':
      return `ปฏิเสธการคุยกับ ${nameOf(experience.withId)}`
    case 'was_declined':
      return `ถูก ${nameOf(experience.withId)} ปฏิเสธการคุย`
  }
}

function formatSigned(value: number): string {
  const rounded = Math.round(value)
  return rounded > 0 ? `+${rounded}` : String(rounded)
}
