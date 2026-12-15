import { ChevronDown, ChevronRight, Dices, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import {
  DEFAULT_OPTIONS,
  MAX_SEED,
  OPTION_RANGES,
  PRESETS,
  matchingPreset,
  normalizeOptions,
  randomSeed,
  type NewGameOptions,
  type PresetId,
} from './newGameOptions'

const PRESET_INFO: Record<PresetId, { label: string; description: string }> = {
  easy: { label: 'ง่าย', description: 'น้ำและอาหารมีเหลือเฟือ งอกเร็ว' },
  normal: { label: 'ปกติ', description: 'สมดุล ตามค่าเริ่มต้น' },
  hard: { label: 'ยาก', description: 'น้ำและอาหารหายาก งอกช้า' },
}

type RangeKey = keyof typeof OPTION_RANGES

const HUMAN_FIELD = { key: 'humanCount', label: 'จำนวนมนุษย์', hint: 'ยิ่งมาก ยิ่งหนักเครื่อง' } as const

const DETAIL_FIELDS: { key: RangeKey; label: string; hint: string }[] = [
  { key: 'lakeCount', label: 'จำนวนทะเลสาบ', hint: 'น้ำน้อย = หาน้ำยาก' },
  { key: 'groveCount', label: 'จำนวนกลุ่มพุ่มไม้อาหาร', hint: 'อาหารน้อย = หาอาหารยาก' },
  { key: 'foodRegrowTicks', label: 'เวลาอาหารงอกใหม่ (tick)', hint: '1 tick = 1 นาทีในโลก' },
]

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400'

function presetSummary(id: PresetId): string {
  const p = PRESETS[id]
  return `น้ำ ${p.lakeCount} · อาหาร ${p.groveCount} · งอก ${p.foodRegrowTicks}`
}

interface Props {
  /** Shown when a world already exists: starting replaces it. */
  replacesWorld: boolean
  /** Null on first run, when there is nothing to go back to. */
  onCancel: (() => void) | null
  onStart: (options: NewGameOptions) => void
}

export function NewGameDialog({ replacesWorld, onCancel, onStart }: Readonly<Props>) {
  const [options, setOptions] = useState<NewGameOptions>(() => ({ ...DEFAULT_OPTIONS, seed: randomSeed() }))
  const [detailOpen, setDetailOpen] = useState(false)
  const [failed, setFailed] = useState(false)
  const titleId = useId()
  const detailId = useId()
  const preset = matchingPreset(options)
  const patch = (change: Partial<NewGameOptions>) => {
    setFailed(false)
    setOptions((current) => normalizeOptions({ ...current, ...change }))
  }

  useEffect(() => {
    if (!onCancel) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const rangeField = ({ key, label, hint }: { key: RangeKey; label: string; hint: string }) => {
    const range = OPTION_RANGES[key]
    return (
      <label key={key} className="flex flex-col gap-1 text-sm">
        <span className="flex justify-between text-slate-300">
          <span>{label}</span>
          <span className="tabular-nums text-slate-100">{options[key]}</span>
        </span>
        <input
          type="range"
          min={range.min}
          max={range.max}
          step={range.step}
          value={options[key]}
          onChange={(event) => patch({ [key]: event.target.valueAsNumber })}
          className={`cursor-pointer ${FOCUS_RING}`}
        />
        <span className="text-xs text-slate-400">
          {range.min} ถึง {range.max} · {hint}
        </span>
      </label>
    )
  }

  return (
    <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 p-3">
      <dialog
        open
        aria-modal="true"
        aria-labelledby={titleId}
        className="static m-0 max-h-full w-full max-w-lg overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-xl"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            try {
              setFailed(false)
              onStart(normalizeOptions(options))
            } catch (error) {
              // The world could not be built (for example no room to place every human); keep the dialog open.
              console.error('New game failed', error)
              setFailed(true)
            }
          }}
        >
          <header className="flex flex-col gap-1">
            <h2 id={titleId} className="m-0 text-lg font-semibold">
              เริ่มโลกใหม่
            </h2>
            <p className="m-0 text-xs text-slate-400">เลือกความยากแล้วกดเริ่ม ค่าอื่นปรับทีหลังได้</p>
          </header>

          {replacesWorld && (
            <p
              role="alert"
              className="m-0 flex items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-300"
            >
              <TriangleAlert size={16} aria-hidden className="shrink-0" />
              โลกที่บันทึกไว้จะถูกแทนที่
            </p>
          )}

          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="mb-2 p-0 text-sm text-slate-300">ความยาก</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(Object.keys(PRESETS) as PresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={preset === id}
                  onClick={() => patch(PRESETS[id])}
                  className={`flex min-h-9 cursor-pointer flex-col gap-1 rounded border p-3 text-left ${FOCUS_RING} ${
                    preset === id
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-slate-600 bg-slate-800 hover:bg-slate-700'
                  }`}
                >
                  <span className="text-sm font-semibold">{PRESET_INFO[id].label}</span>
                  <span className="text-xs text-slate-300">{PRESET_INFO[id].description}</span>
                  <span className="text-xs tabular-nums text-slate-400">{presetSummary(id)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {rangeField(HUMAN_FIELD)}

          <section className="flex flex-col gap-3">
            <h3 className="m-0 text-sm font-normal">
              <button
                type="button"
                aria-expanded={detailOpen}
                aria-controls={detailOpen ? detailId : undefined}
                onClick={() => setDetailOpen((open) => !open)}
                className={`flex w-full cursor-pointer items-center gap-2 rounded px-2 py-2 text-left text-slate-300 hover:bg-slate-800 ${FOCUS_RING}`}
              >
                {detailOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
                <span className="flex-1">ปรับละเอียด</span>
                {preset === null && <span className="text-xs text-sky-300">ปรับเอง</span>}
              </button>
            </h3>
            {detailOpen && (
              <div id={detailId} className="flex flex-col gap-4 px-2">
                {DETAIL_FIELDS.map(rangeField)}
              </div>
            )}
          </section>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-slate-300">Seed</span>
            <span className="flex gap-2">
              <input
                type="number"
                min={1}
                max={MAX_SEED}
                value={options.seed}
                onChange={(event) => patch({ seed: event.target.valueAsNumber })}
                className={`min-w-0 flex-1 rounded border border-slate-600 bg-slate-800 px-2 py-2 tabular-nums ${FOCUS_RING}`}
              />
              <button
                type="button"
                onClick={() => patch({ seed: randomSeed() })}
                className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-slate-600 px-3 py-2 hover:bg-slate-700 ${FOCUS_RING}`}
              >
                <Dices size={16} aria-hidden />
                สุ่ม
              </button>
            </span>
            <span className="text-xs text-slate-400">
              1 ถึง {MAX_SEED.toLocaleString()} · seed เดียวกันได้โลกเดียวกัน
            </span>
          </label>

          {failed && (
            <p
              role="alert"
              className="m-0 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300"
            >
              สร้างโลกด้วยค่านี้ไม่สำเร็จ ลองเปลี่ยน seed หรือลดจำนวนมนุษย์
            </p>
          )}

          <div className="flex justify-end gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className={`min-h-9 cursor-pointer rounded border border-slate-600 px-4 text-sm hover:bg-slate-700 ${FOCUS_RING}`}
              >
                ยกเลิก
              </button>
            )}
            <button
              type="submit"
              autoFocus
              className={`min-h-9 cursor-pointer rounded bg-sky-600 px-5 text-sm font-medium hover:bg-sky-500 ${FOCUS_RING}`}
            >
              เริ่ม
            </button>
          </div>
        </form>
      </dialog>
    </div>
  )
}
