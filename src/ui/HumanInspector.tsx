import type { HumanView } from '../app/store'
import type { Activity, Archetype, NeedKind, Traits } from '../simulation/engine/types'

const ARCHETYPE_LABELS: Record<Archetype, string> = {
  explorer: 'นักสำรวจ',
  settler: 'ผู้ตั้งถิ่นฐาน',
  social: 'นักเข้าสังคม',
}

const NEED_LABELS: Record<NeedKind, string> = {
  hunger: 'ความอิ่ม',
  thirst: 'น้ำในร่างกาย',
  energy: 'พลังงาน',
  social: 'สังคม',
}

const TRAIT_LABELS: Record<keyof Traits, string> = {
  curiosity: 'ความอยากรู้',
  sociability: 'ชอบเข้าสังคม',
  diligence: 'ความขยัน',
  caution: 'ความระวัง',
}

const ACTIVITY_LABELS: Record<Activity['kind'], string> = {
  idle: 'ว่าง',
  explore: 'กำลังสำรวจ',
  gather: 'กำลังเก็บอาหาร',
  eat: 'กำลังกินอาหาร',
  drink: 'กำลังดื่มน้ำ',
  rest: 'กำลังพักผ่อน',
}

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
        <Details human={selected} />
      ) : (
        <p>เลือกตัวละครจากปุ่มด้านบนหรือคลิกบนแผนที่</p>
      )}
    </aside>
  )
}

function Details({ human }: { human: HumanView }) {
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
    </>
  )
}
