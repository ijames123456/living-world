/** Thai labels for simulation values (D-028). Frozen in Wave 1: change on main first. */
import type { Activity, Archetype, Discovery, NeedKind, Traits } from '../simulation/engine/types'

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  explorer: 'นักสำรวจ',
  settler: 'ผู้ตั้งถิ่นฐาน',
  social: 'นักเข้าสังคม',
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
}

export const ACTIVITY_LABELS: Record<Activity['kind'], string> = {
  idle: 'ว่าง',
  explore: 'กำลังสำรวจ',
  gather: 'กำลังเก็บอาหาร',
  eat: 'กำลังกินอาหาร',
  drink: 'กำลังดื่มน้ำ',
  rest: 'กำลังพักผ่อน',
  socialize: 'กำลังไปหาเพื่อนคุย',
  converse: 'กำลังสนทนา',
}

export const DISCOVERY_LABELS: Record<Discovery, string> = {
  water: 'แหล่งน้ำ',
  food: 'พุ่มอาหาร',
  shelter: 'ที่พัก',
}
