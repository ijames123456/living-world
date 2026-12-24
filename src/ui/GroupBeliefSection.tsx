import type { HumanView } from '../app/store'
import { Group } from './Group'
import { groupName } from './groupName'
import { useMessages } from './i18n'
import { Stat } from './Stat'
import { formatTime } from './time'

interface Props {
  /** Null when the human is in no group. */
  group: NonNullable<HumanView['group']> | null
  names: Readonly<Record<string, string>>
}

/**
 * The group a human believes it is in, and whom it believes to be in it. A belief, not the truth.
 *
 * @param props - The belief and the names.
 * @returns The section.
 */
export function GroupBeliefSection({ group, names }: Readonly<Props>) {
  const m = useMessages()
  if (!group) {
    return (
      <Group label={m.inspector.groupTitle}>
        <p className="m-0 text-muted">{m.inspector.inNoGroup}</p>
      </Group>
    )
  }
  return (
    <Group label={m.inspector.groupTitle}>
      <p className="m-0 wrap-anywhere">{groupName(group, names, m)}</p>
      <Stat label={m.inspector.joinedGroup} value={formatTime(group.sinceTick, m)} />
      <p className="m-0 text-muted">{m.inspector.believedMembers}</p>
      {group.memberIds.length === 0 ? (
        <p className="m-0 text-xs text-muted">{m.inspector.noBelievedMembers}</p>
      ) : (
        <ul className="m-0 list-none p-0 wrap-anywhere">
          {group.memberIds.map((id) => (
            <li key={id}>{names[id] ?? id}</li>
          ))}
        </ul>
      )}
    </Group>
  )
}
