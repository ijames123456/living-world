import type { CommunitySummary } from '../simulation/communityView'
import { Group } from './Group'
import { groupName } from './groupName'
import { useMessages } from './i18n'
import { Stat } from './Stat'
import { CONTROL } from './styles'

interface Props {
  communities: CommunitySummary
  /** Names of the living and the dead, by id. */
  names: Readonly<Record<string, string>>
  onFocusGroup: (id: string) => void
}

/**
 * One button per group, which sends the camera to its home, and who is in none.
 *
 * @param props - The groups, the names and the focus handler.
 * @returns The groups section of World Status.
 */
export function GroupsGroup({ communities, names, onFocusGroup }: Readonly<Props>) {
  const m = useMessages()
  return (
    <Group label={m.world.groups}>
      {communities.groups.map((group) => (
        <button
          type="button"
          key={group.id}
          title={m.world.showOnMap}
          onClick={() => onFocusGroup(group.id)}
          className={`${CONTROL} block w-full space-y-1 rounded-md px-1 text-left hover:bg-button`}
        >
          <span className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere text-muted">{groupName(group, names, m)}</span>
            <span className="shrink-0 tabular-nums">{m.world.groupMembers(group.memberIds.length)}</span>
          </span>
          {group.staleBeliefs > 0 && (
            <span className="block text-xs text-muted">{m.world.staleBeliefs(group.staleBeliefs)}</span>
          )}
        </button>
      ))}
      <Stat label={m.world.ungrouped} value={communities.ungrouped} />
    </Group>
  )
}
