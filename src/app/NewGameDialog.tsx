import { useState } from 'react'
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

const PRESET_LABELS: Record<PresetId, string> = { easy: 'ง่าย', normal: 'ปกติ', hard: 'ยาก' }

type RangeKey = keyof typeof OPTION_RANGES

const RANGE_FIELDS: { key: RangeKey; label: string; hint: string }[] = [
  { key: 'humanCount', label: 'จำนวนมนุษย์', hint: 'ยิ่งมาก ยิ่งหนักเครื่อง' },
  { key: 'lakeCount', label: 'จำนวนทะเลสาบ', hint: 'น้ำน้อย = หาน้ำยาก' },
  { key: 'groveCount', label: 'จำนวนกลุ่มพุ่มไม้อาหาร', hint: 'อาหารน้อย = หาอาหารยาก' },
  { key: 'foodRegrowTicks', label: 'เวลาอาหารงอกใหม่ (tick)', hint: '1 tick = 1 นาทีในโลก' },
]

interface Props {
  /** Shown when a world already exists: starting replaces it. */
  replacesWorld: boolean
  /** Null on first run, when there is nothing to go back to. */
  onCancel: (() => void) | null
  onStart: (options: NewGameOptions) => void
}

export function NewGameDialog({ replacesWorld, onCancel, onStart }: Props) {
  const [options, setOptions] = useState<NewGameOptions>(() => ({ ...DEFAULT_OPTIONS, seed: randomSeed() }))
  const preset = matchingPreset(options)
  const patch = (change: Partial<NewGameOptions>) => setOptions((current) => normalizeOptions({ ...current, ...change }))

  return (
    <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 p-3">
      <form
        className="flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-4 shadow-xl"
        onSubmit={(event) => {
          event.preventDefault()
          onStart(normalizeOptions(options))
        }}
      >
        <h2 className="m-0 text-lg font-semibold">เริ่มโลกใหม่</h2>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-slate-300">Seed (1 ถึง {MAX_SEED.toLocaleString()})</span>
          <span className="flex gap-2">
            <input
              type="number"
              min={1}
              max={MAX_SEED}
              value={options.seed}
              onChange={(event) => patch({ seed: event.target.valueAsNumber })}
              className="min-w-0 flex-1 rounded border border-slate-600 bg-slate-800 px-2 py-1"
            />
            <button
              type="button"
              onClick={() => patch({ seed: randomSeed() })}
              className="whitespace-nowrap rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
            >
              สุ่ม
            </button>
          </span>
        </label>

        <div className="flex flex-col gap-1 text-sm">
          <span className="text-slate-300">ความยาก</span>
          <span className="flex gap-2">
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={preset === id}
                onClick={() => patch(PRESETS[id])}
                className={`flex-1 rounded border px-2 py-1 ${
                  preset === id ? 'border-sky-400 bg-sky-500/20 text-sky-200' : 'border-slate-600 hover:bg-slate-700'
                }`}
              >
                {PRESET_LABELS[id]}
              </button>
            ))}
          </span>
          {preset === null && <span className="text-xs text-slate-400">ปรับเอง</span>}
        </div>

        {RANGE_FIELDS.map(({ key, label, hint }) => {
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
              />
              <span className="text-xs text-slate-400">
                {range.min} ถึง {range.max} · {hint}
              </span>
            </label>
          )
        })}

        {replacesWorld && <p className="m-0 text-sm text-amber-300">โลกที่บันทึกไว้จะถูกแทนที่</p>}

        <div className="flex justify-end gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded border border-slate-600 px-3 py-1 text-sm hover:bg-slate-700"
            >
              ยกเลิก
            </button>
          )}
          <button type="submit" className="rounded bg-sky-600 px-3 py-1 text-sm font-medium hover:bg-sky-500">
            เริ่ม
          </button>
        </div>
      </form>
    </div>
  )
}
