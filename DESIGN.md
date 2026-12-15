# DESIGN.md: Living World UI

เอกสารนี้กำหนดหลักการและ token ของ UI ฝั่ง React (`src/app/`, `src/ui/`) ค่าทั้งหมดมาจาก Tailwind class ที่ใช้อยู่จริง ไม่มี theme กลางเพิ่ม ถ้าจะเพิ่ม token ใหม่ ให้แก้เอกสารนี้ก่อน

## 1. หลักการ

1. **โลกคือพระเอก** UI เป็นแค่กรอบ Panel และ dialog ต้องไม่บังโลกเกินจำเป็น
2. **ค่าเริ่มต้นดีพอ** Creator กดปุ่มเดียวแล้วเริ่มได้ ตัวเลือกละเอียดซ่อนไว้ก่อน
3. **บอกผลของตัวเลือก** ทุกตัวเลือกบอกว่าเปลี่ยนอะไรในโลก ไม่ใช่แค่ชื่อ
4. **UI ไม่ตัดสินแทน simulation** UI ส่งค่าผ่าน `normalizeOptions` เท่านั้น ห้ามมีกฎโลกใน component
5. **Keyboard ใช้ได้ครบ** ทุกอย่างที่กดได้ต้อง focus ได้และมี focus ring

## 2. Token

### สี (Tailwind slate + sky เป็นหลัก)

| บทบาท | Class |
|---|---|
| พื้นหลังแอป | `#0f172a` (`body`) |
| Surface (dialog, panel) | `bg-slate-900` / `bg-slate-900/90` |
| Surface รอง (input, การ์ด) | `bg-slate-800` |
| เส้นขอบ | `border-slate-700` (surface), `border-slate-600` (control) |
| ข้อความหลัก | `text-slate-100` |
| ข้อความรอง | `text-slate-300` |
| ข้อความช่วย / hint | `text-slate-400` |
| Accent / เลือกอยู่ | `sky-400` ขอบ, `bg-sky-500/20` พื้น, `text-sky-200` ข้อความ |
| Primary action | `bg-sky-600`, hover `bg-sky-500` |
| คำเตือน | `text-amber-300`, พื้น `bg-amber-500/10`, ขอบ `border-amber-500/40` |
| Overlay | `bg-slate-950/70` |

ห้ามใช้สีเป็นตัวบอกสถานะอย่างเดียว ต้องมีข้อความหรือไอคอนคู่กัน

### Typography

- Font: `IBM Plex Sans Thai` (`--font-sans`) ตัวเลขใช้ `tabular-nums`
- หัวข้อ dialog `text-lg font-semibold`
- ชื่อ field / ข้อความทั่วไป `text-sm`
- hint, ข้อความรอง `text-xs text-slate-400`

### Spacing, radius, shadow

- ช่องว่างในกลุ่ม `gap-2`, ระหว่างกลุ่ม `gap-4`, padding dialog `p-4` (`p-3` ที่ overlay)
- Radius: control `rounded`, surface `rounded-lg`
- Shadow: dialog `shadow-xl`, panel `shadow-lg`

## 3. Component

### Button

| ชนิด | Class | ใช้เมื่อ |
|---|---|---|
| Primary | `bg-sky-600 hover:bg-sky-500 font-medium` | action หลักของหน้า มีได้หน้าละ 1 ปุ่ม |
| Secondary | `border border-slate-600 hover:bg-slate-700` | ยกเลิก, สุ่ม |
| Toggle | secondary + `aria-pressed`; เลือกอยู่ใช้สี accent | preset |

ทุกปุ่ม: ขนาดสัมผัสอย่างน้อย 36 px สูง, `cursor-pointer`, focus ring `focus-visible:outline-2 focus-visible:outline-sky-400`

### Preset card

การ์ดที่กดเลือกได้ (`button` + `aria-pressed`) ประกอบด้วย ชื่อ, คำอธิบายหนึ่งบรรทัด, ค่าสรุป สถานะเลือกอยู่ใช้สี accent ครบทั้งขอบและพื้น

### Slider field

`label` ครอบทั้งหมด: บรรทัดบนคือชื่อกับค่าปัจจุบัน (`tabular-nums`), ตามด้วย `input[type=range]`, บรรทัดล่างคือช่วงค่าและ hint

### Disclosure (พับได้)

ปุ่มหัวข้อมี `aria-expanded` และ `aria-controls` ไอคอน chevron จาก `lucide-react` (รูปแบบเดียวกับ `Panel`)

## 4. Accessibility

- dialog ใช้ `role="dialog"`, `aria-modal="true"`, `aria-labelledby` ชี้หัวข้อ
- `Esc` ปิด dialog เมื่อมี `onCancel`
- Focus เริ่มที่ปุ่มหลักเมื่อเปิด
- ข้อความคำเตือนที่กระทบข้อมูลใช้ `role="alert"`
- Contrast ข้อความอย่างน้อย 4.5:1 บนพื้นที่ใช้อยู่

## 5. หน้าจอ "เริ่มโลกใหม่"

ที่มา: `src/app/NewGameDialog.tsx` ตรรกะค่าอยู่ใน `src/app/newGameOptions.ts` (ไม่เปลี่ยน)

### ลำดับจากบนลงล่าง

1. **หัวข้อ** "เริ่มโลกใหม่" พร้อมบรรทัดรอง "เลือกความยากแล้วกดเริ่ม ค่าอื่นปรับทีหลังได้"
2. **คำเตือนแทนที่โลก** (เฉพาะเมื่อ `replacesWorld`) แถบสี amber ใต้หัวข้อ เห็นก่อนตัดสินใจ: "โลกที่บันทึกไว้จะถูกแทนที่"
3. **ความยาก** การ์ด 3 ใบเรียงแถว (มือถือเรียงคอลัมน์)

   | Preset | คำอธิบาย | สรุปค่า |
   |---|---|---|
   | ง่าย | น้ำและอาหารมีเหลือเฟือ งอกเร็ว | จาก `PRESETS.easy` |
   | ปกติ | สมดุล ตามค่าเริ่มต้น | จาก `PRESETS.normal` |
   | ยาก | น้ำและอาหารหายาก งอกช้า | จาก `PRESETS.hard` |

   สรุปค่าอ่านจาก `PRESETS` โดยตรง ห้ามพิมพ์เลขซ้ำใน component เมื่อค่าไม่ตรง preset ใดเลย ไม่มีการ์ดไหนถูกเลือก และ disclosure แสดงป้าย "ปรับเอง"
4. **จำนวนมนุษย์** slider แยกออกมาเห็นตลอด เพราะไม่ใช่ส่วนหนึ่งของ preset
5. **ปรับละเอียด** disclosure ปิดไว้เป็นค่าเริ่มต้น ข้างในมี slider ทะเลสาบ, กลุ่มพุ่มไม้อาหาร, เวลาอาหารงอกใหม่ (tick, 1 tick = 1 นาทีในโลก) ปรับค่าเอง preset จะเลิกถูกเลือกเองจาก `matchingPreset`
6. **Seed** แถวเดียว: input ตัวเลข + ปุ่ม "สุ่ม" พร้อม hint ช่วงค่า (1 ถึง 999,999) และ "seed เดียวกันได้โลกเดียวกัน"
7. **ปุ่ม** ขวาล่าง: "ยกเลิก" (secondary, เฉพาะเมื่อมี `onCancel`) และ "เริ่ม" (primary)

### พฤติกรรม

- เปิดมา seed สุ่มใหม่ ค่าอื่นเป็น `DEFAULT_OPTIONS`
- ทุกการแก้ผ่าน `normalizeOptions` ก่อนเข้า state และก่อน `onStart`
- กด preset เปลี่ยนเฉพาะ lake, grove, regrow ไม่แตะ seed และจำนวนมนุษย์
- Submit ด้วย `Enter` ได้
- Dialog สูงเกินจอ: เลื่อนภายใน (`overflow-y-auto`) ไม่เลื่อนทั้งหน้า

### ไม่อยู่ในขอบเขต

ตัวเลือกใหม่ของโลก, preview แผนที่, ชื่อโลก ถ้าต้องการต้องเพิ่มใน `newGameOptions.ts` และขออนุมัติก่อน
