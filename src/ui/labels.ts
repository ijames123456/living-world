/** Thai labels for simulation values (D-028). Frozen in Wave 1: change on main first. */
import type { Activity, Archetype, Discovery, NeedKind, Traits } from '../simulation/engine/types'

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  explorer: 'นักสำรวจ',
  settler: 'ผู้ตั้งถิ่นฐาน',
  social: 'นักเข้าสังคม',
  hunter: 'นักล่า',
  caretaker: 'ผู้ดูแล',
  loner: 'ผู้รักสันโดษ',
}

export const NEED_LABELS: Record<NeedKind, string> = {
  hunger: 'ความอิ่ม',
  thirst: 'น้ำในร่างกาย',
  energy: 'พลังงาน',
  social: 'สังคม',
}

export const TRAIT_LABELS: Record<keyof Traits, string> = {
  curiosity: 'ความอยากรู้',
  sociability: 'ชอบเข้าสังคม',
  diligence: 'ความขยัน',
  caution: 'ความระวัง',
  courage: 'ความกล้า',
  generosity: 'ความเอื้อเฟื้อ',
  patience: 'ความอดทน',
}

export const ACTIVITY_LABELS: Record<Activity['kind'], string> = {
  idle: 'ว่าง',
  explore: 'กำลังสำรวจ',
  gather: 'กำลังเก็บอาหาร',
  gather_wood: 'กำลังตัดไม้',
  eat: 'กำลังกินอาหาร',
  drink: 'กำลังดื่มน้ำ',
  rest: 'กำลังพักผ่อน',
  socialize: 'กำลังไปหาเพื่อนคุย',
  converse: 'กำลังสนทนา',
  share_food: 'กำลังเอาอาหารไปให้',
  hunt: 'กำลังล่ากวาง',
  build: 'กำลังสร้างที่พัก',
}

/**
 * Wood trees had ids `tree-N` (D-061, superseded by D-073); `found_empty` names the place by id
 * only. Kept so entries from before D-073 still read right.
 */
export function isTreeId(placeId: string | undefined): boolean {
  return placeId?.startsWith('tree-') ?? false
}

export const DISCOVERY_LABELS: Record<Discovery, string> = {
  water: 'แหล่งน้ำ',
  food: 'พุ่มอาหาร',
  shelter: 'ที่พัก',
}
