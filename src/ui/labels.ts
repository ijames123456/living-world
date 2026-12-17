/** Thai labels for simulation values (D-028). Frozen in Wave 1: change on main first. */
import type { TileProblem } from '../app/store'
import type { Activity, Archetype, DeathCause, Discovery, NeedKind, Sex, Traits } from '../simulation/engine/types'

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  explorer: 'นักสำรวจ',
  settler: 'ผู้ตั้งถิ่นฐาน',
  social: 'นักเข้าสังคม',
  hunter: 'นักล่า',
  caretaker: 'ผู้ดูแล',
  loner: 'ผู้รักสันโดษ',
}

export const CAUSE_LABELS: Record<DeathCause, string> = {
  old_age: 'ชราภาพ',
  hunger: 'อดอาหาร',
  thirst: 'ขาดน้ำ',
  wolf: 'หมาป่า',
  removed: 'ผู้สร้างนำออก',
}

export const SEX_LABELS: Record<Sex, string> = {
  male: 'ชาย',
  female: 'หญิง',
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

/** Why a Creator command is refused (V2.1, D-078). */
export const PROBLEM_LABELS: Record<TileProblem, string> = {
  unknown_command: 'ไม่รู้จักคำสั่ง',
  population_off: 'โลกนี้ไม่มีระบบประชากร',
  population_full: 'ประชากรเต็มแล้ว',
  bad_choice: 'เพศหรือบุคลิกไม่ถูกต้อง',
  out_of_map: 'อยู่นอกแผนที่',
  not_grass: 'ต้องเป็นพื้นหญ้า',
  outside_base: 'เดินจากที่พักแรกไปไม่ถึง',
  in_shelter: 'อยู่ในที่พัก',
  shelter_entry: 'อยู่หน้าประตูที่พัก',
  occupied: 'มีพุ่มอาหารอยู่แล้ว',
  bush_crowded: 'รอบพุ่มต้องเป็นหญ้าว่างทั้ง 8 ช่อง',
  someone_there: 'มีคนหรือสัตว์ยืนอยู่',
  unknown_resource: 'ไม่พบพุ่มนี้',
  not_food: 'ไม่ใช่พุ่มอาหาร',
  unknown_human: 'ไม่พบตัวละครนี้',
  unknown_need: 'ไม่รู้จักความต้องการนี้',
  unknown_trait: 'ไม่รู้จักบุคลิกนี้',
  out_of_range: 'ค่าอยู่นอกช่วง',
  no_human: 'เลือกตัวละครก่อน',
}
