import { Crosshair } from 'lucide-react'
import type { HumanView } from '../app/store'
import { useMessages } from './i18n'
import type { Props } from './inspectorProps'
import { BUTTON, TOGGLE } from './styles'

type PickerProps = Pick<Props, 'humans' | 'onSelect' | 'following' | 'onFollow'> & { selected: HumanView | undefined }

/**
 * One button per human and the full width follow camera button.
 *
 * @param props - The humans, the selected one, and the select and follow handlers.
 * @returns The buttons.
 */
export function HumanPicker({ humans, selected, onSelect, following, onFollow }: Readonly<PickerProps>) {
  const m = useMessages()
  return (
    <div className="flex flex-wrap gap-0.5">
      {humans.map((human) => (
        <button
          type="button"
          key={human.id}
          aria-pressed={human.id === selected?.id}
          onClick={() => onSelect(human.id)}
          className={`${TOGGLE} min-w-11 rounded-md px-3`}
        >
          {human.identity.name}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={following}
        disabled={!selected}
        onClick={() => onFollow(!following)}
        className={`${BUTTON} flex w-full items-center justify-center gap-1 rounded-md px-3 enabled:hover:bg-button-hover aria-pressed:bg-accent aria-pressed:text-accent-ink aria-pressed:font-semibold aria-pressed:enabled:hover:bg-accent`}
      >
        <Crosshair size={14} aria-hidden />
        {m.inspector.followCamera}
      </button>
    </div>
  )
}
