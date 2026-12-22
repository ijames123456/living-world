import { useState, type SyntheticEvent } from 'react'
import type { BushView, HumanView, Newcomer, TileProblem, ToolMode } from '../app/store'
import type { Archetype, Command, CommandError, NeedKind, Sex, Traits } from '../simulation/engine/types'
import { Group } from './Group'
import { useMessages } from './i18n'
import { BUTTON, CONTROL, GROUP, TOGGLE } from './styles'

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
  const messages = useMessages()
  // With a tool armed, narrow screens keep only what the tool needs so the map stays tappable.
  // CSS only: unmounting would lose half-typed values.
  const editorsClass = tool === 'select' ? undefined : 'max-md:hidden'
  return (
    <div>
      <ToolPicker tool={tool} onTool={onTool} population={population} />
      <p className="m-0 mt-2 text-slate-400">{TOOLS.find(({ id }) => id === tool)!.hint}</p>
      {tool === 'add_human' && <NewcomerPicker newcomer={newcomer} onChange={onNewcomer} />}
      {problem && <output className="mt-2 block text-rose-300">{messages.problem[problem]}</output>}
      <div className={editorsClass}>
        {bush && <BushEditor bush={bush} onIssue={onIssue} />}
        {human ? (
          <HumanEditors key={human.id} human={human} onIssue={onIssue} population={population} />
        ) : (
          <p className="m-0 mt-3 text-slate-400">เลือกตัวละครเพื่อแก้ความต้องการและบุคลิก</p>
        )}
      </div>
    </div>
  )
}

/**
 * The food editor of the selected bush.
 *
 * @param props - The bush and the command handler.
 * @returns The section.
 */
function BushEditor({ bush, onIssue }: Readonly<{ bush: BushView; onIssue: Props['onIssue'] }>) {
  return (
    <Group label="พุ่มอาหาร" heading="พุ่มอาหารที่เลือก">
      <ValueEditor
        key={bush.id}
        label="อาหาร"
        current={bush.amount}
        max={bush.capacity}
        step={1}
        onApply={(amount) => onIssue({ type: 'set_food', resourceId: bush.id, amount })}
      />
    </Group>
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
    <fieldset aria-label="เครื่องมือ" className="m-0 grid min-w-0 grid-cols-4 gap-1 border-0 p-0">
      {tools.map(({ id, label }) => (
        <button
          type="button"
          key={id}
          aria-pressed={id === tool}
          onClick={() => onTool(id)}
          className={`${TOGGLE} min-w-0 rounded-md px-0.5`}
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
  const messages = useMessages()
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <select
        aria-label="เพศ"
        value={newcomer.sex}
        onChange={(event) => onChange({ ...newcomer, sex: event.target.value as Sex })}
        className={`${BUTTON} rounded-md px-2`}
      >
        {(Object.keys(messages.sex) as Sex[]).map((sex) => (
          <option key={sex} value={sex}>{messages.sex[sex]}</option>
        ))}
      </select>
      <select
        aria-label="บุคลิกหลัก"
        value={newcomer.archetype}
        onChange={(event) => onChange({ ...newcomer, archetype: event.target.value as Archetype })}
        className={`${BUTTON} rounded-md px-2`}
      >
        {(Object.keys(messages.archetype) as Archetype[]).map((archetype) => (
          <option key={archetype} value={archetype}>{messages.archetype[archetype]}</option>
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
  const messages = useMessages()
  return (
    <Group label="ความต้องการ" heading={`ความต้องการของ ${human.identity.name} (0–100)`}>
      {(Object.keys(messages.need) as NeedKind[]).map((need) => (
        <ValueEditor
          key={need}
          label={messages.need[need]}
          current={Math.round(human.needs[need])}
          max={100}
          step={1}
          onApply={(value) => onIssue({ type: 'set_need', humanId: human.id, need, value })}
        />
      ))}
    </Group>
  )
}

/**
 * The trait editors of one human, one value editor per trait.
 *
 * @param props - The human and the command handler.
 * @returns The section.
 */
function TraitEditors({ human, onIssue }: Readonly<{ human: HumanView; onIssue: Props['onIssue'] }>) {
  const messages = useMessages()
  return (
    <Group label="บุคลิก" heading={`บุคลิกของ ${human.identity.name} (0–1)`}>
      {(Object.keys(messages.trait) as (keyof Traits)[]).map((trait) => (
        <ValueEditor
          key={trait}
          label={messages.trait[trait]}
          current={Math.round(human.personality[trait] * 100) / 100}
          max={1}
          step={0.01}
          onApply={(value) => onIssue({ type: 'set_trait', humanId: human.id, trait, value })}
        />
      ))}
    </Group>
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
        <div className={GROUP}>
          <button
            type="button"
            onClick={() => onIssue({ type: 'remove_human', humanId: human.id })}
            className={`${CONTROL} w-full rounded-md bg-rose-800 px-2 text-xs hover:bg-rose-700`}
          >
            นำ {human.identity.name} ออกจากโลก
          </button>
        </div>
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
  const messages = useMessages()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<CommandError | null>(null)
  /** Applies the draft, keeping it when refused. @param event - The submit event. */
  const submit = (event: SyntheticEvent) => {
    event.preventDefault()
    const result = onApply(Number(draft))
    setError(result)
    if (result === null) setDraft('')
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 wrap-anywhere text-slate-300">{label}</span>
      <span className="w-10 text-right font-semibold tabular-nums">{current}</span>
      <input
        type="number"
        aria-label={`ค่าใหม่ของ${label}`}
        min={0}
        max={max}
        step={step}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        className="min-h-11 w-16 rounded-md border border-slate-600 bg-slate-800 px-1 text-right focus-visible:outline-2 focus-visible:outline-sky-400"
      />
      <button
        type="submit"
        disabled={draft === ''}
        className={`${BUTTON} rounded-md px-3 enabled:hover:bg-slate-600`}
      >
        ตั้งค่า
      </button>
      {error && <output className="w-full text-rose-300">{messages.problem[error]}</output>}
    </form>
  )
}
