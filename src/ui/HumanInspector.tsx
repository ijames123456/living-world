import type { Archetype, Human, NeedKind, Traits } from '../simulation/engine/types'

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

interface Props {
  humans: Human[]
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

function Details({ human }: { human: Human }) {
  return (
    <>
      <h2>{human.identity.name}</h2>
      <p>{ARCHETYPE_LABELS[human.identity.archetype]}</p>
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
