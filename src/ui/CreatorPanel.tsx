import { useState, type SyntheticEvent } from 'react'
import type { BushView, HumanView, Newcomer, TileProblem, ToolMode } from '../app/store'
import type { Archetype, Command, CommandError, NeedKind, Sex, Traits } from '../simulation/engine/types'
import { ARCHETYPE_LABELS, NEED_LABELS, PROBLEM_LABELS, SEX_LABELS, TRAIT_LABELS } from './labels'

interface Props {
  tool: ToolMode
  onTool: (tool: ToolMode) => void
  newcomer: Newcomer
  onNewcomer: (newcomer: Newcomer) => void
  /** The world has a population (v2.2): humans can be added and removed. */
  population: boolean
  problem: TileProblem | null
  /** The selected human, if any. */
  human: HumanView | undefined
  bush: BushView | null
  onIssue: (command: Command) => CommandError | null
}

const TOOLS: { id: ToolMode; label: string; hint: string }[] = [
  { id: 'select', label: 'เลือก', hint: 'คลิกตัวละครหรือพุ่มอาหารบนแผนที่' },
  { id: 'place_food', label: 'วางอาหาร', hint: 'คลิกพื้นหญ้าเพื่อวางพุ่มอาหารเต็มพุ่ม กด Esc เพื่อเลิก' },
  { id: 'move_human', label: 'ย้ายคน', hint: 'คลิกช่องปลายทางของตัวละครที่เลือก กด Esc เพื่อเลิก' },
  { id: 'add_human', label: 'เพิ่มคน', hint: 'คลิกพื้นหญ้าเพื่อเพิ่มผู้ใหญ่คนใหม่ตามเพศและบุคลิกที่เลือก กด Esc เพื่อเลิก' },
]

/**
 * The Creator's controls (V2.1, D-078). Everything here goes through a command.
 *
 * @param props - The tool state, the selected human and bush, and the command handler.
 * @returns The panel body.
 */
export function CreatorPanel({ tool, onTool, newcomer, onNewcomer, population, problem, human, bush, onIssue }: Readonly<Props>) {
  return (
    <div className="flex flex-col gap-3">
      <ToolPicker tool={tool} onTool={onTool} population={population} />
      <p className="m-0 text-slate-400">{TOOLS.find(({ id }) => id === tool)!.hint}</p>
      {tool === 'add_human' && <NewcomerPicker newcomer={newcomer} onChange={onNewcomer} />}
      {problem && <output className="text-rose-300">{PROBLEM_LABELS[problem]}</output>}
      {bush && (
        <section aria-label="พุ่มอาหาร" className="flex flex-col gap-1">
          <h3 className="m-0 text-xs font-semibold text-slate-300">พุ่มอาหารที่เลือก</h3>
          <ValueEditor
            key={bush.id}
            label="อาหาร"
            current={bush.amount}
            max={bush.capacity}
            step={1}
            onApply={(amount) => onIssue({ type: 'set_food', resourceId: bush.id, amount })}
          />
        </section>
      )}
      {human ? (
        <HumanEditors key={human.id} human={human} onIssue={onIssue} population={population} />
      ) : (
        <p className="m-0 text-slate-400">เลือกตัวละครเพื่อแก้ความต้องการและบุคลิก</p>
      )}
    </div>
  )
}

/**
 * The tool buttons; adding a human is offered only when the world has a population.
 *
 * @param props - The active tool, the pick handler and whether the world has a population.
 * @returns The fieldset with one button per tool.
 */
function ToolPicker({ tool, onTool, population }: Readonly<Pick<Props, 'tool' | 'onTool' | 'population'>>) {
  const tools = TOOLS.filter(({ id }) => population || id !== 'add_human')
  return (
    <fieldset aria-label="เครื่องมือ" className="m-0 flex flex-wrap gap-1 border-0 p-0">
      {tools.map(({ id, label }) => (
        <button
          type="button"
          key={id}
          aria-pressed={id === tool}
          onClick={() => onTool(id)}
          className="cursor-pointer rounded-md bg-slate-700 px-2 py-1 text-xs hover:bg-slate-600 aria-pressed:bg-emerald-700 aria-pressed:font-semibold"
        >
          {label}
        </button>
      ))}
    </fieldset>
  )
}

/**
 * The sex and archetype selects for the human the Creator is about to add.
 *
 * @param props - The current choice and the change handler.
 * @returns The two selects.
 */
function NewcomerPicker({ newcomer, onChange }: Readonly<{ newcomer: Newcomer; onChange: Props['onNewcomer'] }>) {
  return (
    <div className="flex flex-wrap gap-2">
      <select
        aria-label="เพศ"
        value={newcomer.sex}
        onChange={(event) => onChange({ ...newcomer, sex: event.target.value as Sex })}
        className="rounded-md bg-slate-700 px-2 py-1 text-xs"
      >
        {(Object.keys(SEX_LABELS) as Sex[]).map((sex) => (
          <option key={sex} value={sex}>{SEX_LABELS[sex]}</option>
        ))}
      </select>
      <select
        aria-label="บุคลิกหลัก"
        value={newcomer.archetype}
        onChange={(event) => onChange({ ...newcomer, archetype: event.target.value as Archetype })}
        className="rounded-md bg-slate-700 px-2 py-1 text-xs"
      >
        {(Object.keys(ARCHETYPE_LABELS) as Archetype[]).map((archetype) => (
          <option key={archetype} value={archetype}>{ARCHETYPE_LABELS[archetype]}</option>
        ))}
      </select>
    </div>
  )
}

/**
 * The need editors of one human, one value editor per need.
 *
 * @param props - The human and the command handler.
 * @returns The section.
 */
function NeedEditors({ human, onIssue }: Readonly<{ human: HumanView; onIssue: Props['onIssue'] }>) {
  return (
    <section aria-label="ความต้องการ" className="flex flex-col gap-1">
      <h3 className="m-0 text-xs font-semibold text-slate-300">ความต้องการของ {human.identity.name} (0–100)</h3>
      {(Object.keys(NEED_LABELS) as NeedKind[]).map((need) => (
        <ValueEditor
          key={need}
          label={NEED_LABELS[need]}
          current={Math.round(human.needs[need])}
          max={100}
          step={1}
          onApply={(value) => onIssue({ type: 'set_need', humanId: human.id, need, value })}
        />
      ))}
    </section>
  )
}

/**
 * The trait editors of one human, one value editor per trait.
 *
 * @param props - The human and the command handler.
 * @returns The section.
 */
function TraitEditors({ human, onIssue }: Readonly<{ human: HumanView; onIssue: Props['onIssue'] }>) {
  return (
    <section aria-label="บุคลิก" className="flex flex-col gap-1">
      <h3 className="m-0 text-xs font-semibold text-slate-300">บุคลิกของ {human.identity.name} (0–1)</h3>
      {(Object.keys(TRAIT_LABELS) as (keyof Traits)[]).map((trait) => (
        <ValueEditor
          key={trait}
          label={TRAIT_LABELS[trait]}
          current={Math.round(human.personality[trait] * 100) / 100}
          max={1}
          step={0.01}
          onApply={(value) => onIssue({ type: 'set_trait', humanId: human.id, trait, value })}
        />
      ))}
    </section>
  )
}

/**
 * The editors of the selected human: remove button, needs and traits.
 *
 * @param props - The human, the command handler and whether the world has a population.
 * @returns The editors.
 */
function HumanEditors({ human, onIssue, population }: Readonly<{ human: HumanView; onIssue: Props['onIssue']; population: boolean }>) {
  return (
    <>
      {population && (
        <button
          type="button"
          onClick={() => onIssue({ type: 'remove_human', humanId: human.id })}
          className="cursor-pointer self-start rounded-md bg-rose-800 px-2 py-1 text-xs hover:bg-rose-700"
        >
          นำ {human.identity.name} ออกจากโลก
        </button>
      )}
      <NeedEditors human={human} onIssue={onIssue} />
      <TraitEditors human={human} onIssue={onIssue} />
    </>
  )
}

interface EditorProps {
  label: string
  current: number
  max: number
  step: number
  onApply: (value: number) => CommandError | null
}

/**
 * The live value beside a draft. One command per Apply, so the log stays small.
 *
 * @param props - The label, the live value, the input range and the apply handler.
 * @returns The editor form.
 */
function ValueEditor({ label, current, max, step, onApply }: Readonly<EditorProps>) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<CommandError | null>(null)
  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    const result = onApply(Number(draft))
    setError(result)
    if (result === null) setDraft('')
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <span className="flex-1">{label}</span>
      <span className="w-10 text-right tabular-nums text-slate-400">{current}</span>
      <input
        type="number"
        aria-label={`ค่าใหม่ของ${label}`}
        min={0}
        max={max}
        step={step}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="w-16 rounded border border-slate-600 bg-slate-800 px-1 py-0.5 text-right"
      />
      <button
        type="submit"
        disabled={draft === ''}
        className="cursor-pointer rounded-md bg-slate-700 px-2 py-0.5 text-xs hover:bg-slate-600 disabled:cursor-not-allowed disabled:opacity-40"
      >
        ตั้งค่า
      </button>
      {error && <output className="w-full text-rose-300">{PROBLEM_LABELS[error]}</output>}
    </form>
  )
}
