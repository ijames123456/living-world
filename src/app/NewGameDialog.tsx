import { ChevronDown, ChevronRight, Dices, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useState, type SyntheticEvent } from 'react'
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

/**
 * One-line summary of what a difficulty preset sets.
 *
 * @param id - The preset to describe.
 * @returns The lake, grove and regrow values as display text.
 */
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

interface RangeFieldProps {
  field: { key: RangeKey; label: string; hint: string }
  options: NewGameOptions
  onPatch: (change: Partial<NewGameOptions>) => void
}

/**
 * A labelled slider for one numeric option, with its range and hint underneath.
 *
 * @param props - The field definition, the current options and the patch handler.
 * @returns The slider with its label.
 */
function RangeField({ field: { key, label, hint }, options, onPatch }: Readonly<RangeFieldProps>) {
  const range = OPTION_RANGES[key]
  return (
    <label className="flex flex-col gap-1 text-sm">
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
        onChange={(event) => onPatch({ [key]: event.target.valueAsNumber })}
        className={`cursor-pointer ${FOCUS_RING}`}
      />
      <span className="text-xs text-slate-400">
        {range.min} ถึง {range.max} · {hint}
      </span>
    </label>
  )
}

/**
 * Closes the dialog on Escape when it can be cancelled.
 *
 * @param onCancel - The cancel handler, or null when there is nothing to go back to.
 */
function useEscapeToCancel(onCancel: (() => void) | null): void {
  useEffect(() => {
    if (!onCancel) return
    /**
     * Calls the cancel handler when the pressed key is Escape.
     *
     * @param event - The keyboard event.
     */
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])
}

interface PresetPickerProps {
  preset: PresetId | null
  onPick: (id: PresetId) => void
}

/**
 * The difficulty buttons; the one matching the current options is pressed.
 *
 * @param props - The matching preset, or null for custom values, and the pick handler.
 * @returns The fieldset with one button per preset.
 */
function PresetPicker({ preset, onPick }: Readonly<PresetPickerProps>) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-2 p-0 text-sm text-slate-300">ความยาก</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => onPick(id)}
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
  )
}

interface DetailSectionProps {
  preset: PresetId | null
  options: NewGameOptions
  onPatch: (change: Partial<NewGameOptions>) => void
}

/**
 * The collapsible "fine tune" section with the lake, grove and regrow sliders.
 *
 * @param props - The matching preset, the current options and the patch handler.
 * @returns The section.
 */
function DetailSection({ preset, options, onPatch }: Readonly<DetailSectionProps>) {
  const [open, setOpen] = useState(false)
  const detailId = useId()
  return (
    <section className="flex flex-col gap-3">
      <h3 className="m-0 text-sm font-normal">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          onClick={() => setOpen((wasOpen) => !wasOpen)}
          className={`flex w-full cursor-pointer items-center gap-2 rounded px-2 py-2 text-left text-slate-300 hover:bg-slate-800 ${FOCUS_RING}`}
        >
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          <span className="flex-1">ปรับละเอียด</span>
          {preset === null && <span className="text-xs text-sky-300">ปรับเอง</span>}
        </button>
      </h3>
      {open && (
        <div id={detailId} className="flex flex-col gap-4 px-2">
          {DETAIL_FIELDS.map((field) => (
            <RangeField key={field.key} field={field} options={options} onPatch={onPatch} />
          ))}
        </div>
      )}
    </section>
  )
}

/**
 * The seed input with its random button and range hint.
 *
 * @param props - The current seed and the patch handler.
 * @returns The labelled seed field.
 */
function SeedField({ seed, onPatch }: Readonly<{ seed: number; onPatch: (change: Partial<NewGameOptions>) => void }>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-300">Seed</span>
      <span className="flex gap-2">
        <input
          type="number"
          min={1}
          max={MAX_SEED}
          value={seed}
          onChange={(event) => onPatch({ seed: event.target.valueAsNumber })}
          className={`min-w-0 flex-1 rounded border border-slate-600 bg-slate-800 px-2 py-2 tabular-nums ${FOCUS_RING}`}
        />
        <button
          type="button"
          onClick={() => onPatch({ seed: randomSeed() })}
          className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded border border-slate-600 px-3 py-2 hover:bg-slate-700 ${FOCUS_RING}`}
        >
          <Dices size={16} aria-hidden />
          สุ่ม
        </button>
      </span>
      <span className="text-xs text-slate-400">1 ถึง {MAX_SEED.toLocaleString()} · seed เดียวกันได้โลกเดียวกัน</span>
    </label>
  )
}

/**
 * The Cancel (when allowed) and Start buttons.
 *
 * @param props - The cancel handler, or null on first run.
 * @returns The button row.
 */
function DialogActions({ onCancel }: Readonly<{ onCancel: (() => void) | null }>) {
  return (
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
  )
}

/**
 * The form state of the dialog: options, the failure flag, and the change and submit handlers.
 *
 * @param onStart - Starts the game with the normalized options; may throw when the world cannot be built.
 * @returns The options, the failure flag, `patch` for changes and `submit` for the form.
 */
function useNewGameForm(onStart: (options: NewGameOptions) => void) {
  const [options, setOptions] = useState<NewGameOptions>(() => ({ ...DEFAULT_OPTIONS, seed: randomSeed() }))
  const [failed, setFailed] = useState(false)
  /**
   * Applies a change to the options and clears the failure flag.
   *
   * @param change - The options to overwrite; the result is normalized.
   */
  const patch = (change: Partial<NewGameOptions>) => {
    setFailed(false)
    setOptions((current) => normalizeOptions({ ...current, ...change }))
  }
  /**
   * Handles the form submit: starts the game, or flags the failure when that throws.
   *
   * @param event - The submit event, whose default is prevented.
   */
  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    try {
      setFailed(false)
      onStart(normalizeOptions(options))
    } catch (error) {
      // The world could not be built (for example no room to place every human); keep the dialog open.
      console.error('New game failed', error)
      setFailed(true)
    }
  }
  return { options, failed, patch, submit }
}

/**
 * The New Game dialog: difficulty presets, fine tuning, seed, and the start button.
 *
 * @param props - Whether a world gets replaced, the cancel handler and the start handler.
 * @returns The modal dialog.
 */
export function NewGameDialog({ replacesWorld, onCancel, onStart }: Readonly<Props>) {
  const { options, failed, patch, submit } = useNewGameForm(onStart)
  const titleId = useId()
  const preset = matchingPreset(options)
  useEscapeToCancel(onCancel)

  return (
    <div className="pointer-events-auto absolute inset-0 z-10 flex items-center justify-center bg-slate-950/70 p-3">
      <dialog
        open
        aria-modal="true"
        aria-labelledby={titleId}
        className="static m-0 max-h-full w-full max-w-lg overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-xl"
      >
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <DialogHeader titleId={titleId} replacesWorld={replacesWorld} />
          <PresetPicker preset={preset} onPick={(id) => patch(PRESETS[id])} />
          <RangeField field={HUMAN_FIELD} options={options} onPatch={patch} />
          <DetailSection preset={preset} options={options} onPatch={patch} />
          <SeedField seed={options.seed} onPatch={patch} />
          {failed && <FailedNote />}
          <DialogActions onCancel={onCancel} />
        </form>
      </dialog>
    </div>
  )
}

/**
 * The title block, with the warning when starting replaces the saved world.
 *
 * @param props - The id of the title element and whether a world gets replaced.
 * @returns The header and the optional warning.
 */
function DialogHeader({ titleId, replacesWorld }: Readonly<{ titleId: string; replacesWorld: boolean }>) {
  return (
    <>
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
    </>
  )
}

/**
 * The error shown when the world could not be built from the chosen options.
 *
 * @returns The alert paragraph.
 */
function FailedNote() {
  return (
    <p role="alert" className="m-0 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
      สร้างโลกด้วยค่านี้ไม่สำเร็จ ลองเปลี่ยน seed หรือลดจำนวนมนุษย์
    </p>
  )
}
