/**
 * Groups as an observer sees them, for World Status (V3_COMMUNITIES.md section 8). Read-only, and
 * only the UI side may import it: no human ever learns a whole group this way (A1).
 */
import { compareStrings } from '../shared/utils/compare'
import type { TilePos } from '../shared/utils/grid'
import type { Human, WorldState } from './engine/types'
import { listHumans } from './selectors'

/** Who started a group and when, both read from its id. */
export interface GroupOrigin {
  founderId: string
  foundedTick: number
}

export interface GroupSummary extends GroupOrigin {
  id: string
  home: TilePos
  /** Living humans who hold the id. */
  memberIds: string[]
  /** Entries in the members' lists that name someone dead or no longer in the group. */
  staleBeliefs: number
}

export interface CommunitySummary {
  /** Largest first, then by id. */
  groups: GroupSummary[]
  /** Living humans in no group. */
  ungrouped: number
}

/**
 * Splits a group id, `founder:tick`.
 * @param id The group id.
 * @returns The founder and the tick of the founding.
 */
export function groupOrigin(id: string): GroupOrigin {
  const at = id.lastIndexOf(':')
  return { founderId: id.slice(0, at), foundedTick: Number(id.slice(at + 1)) }
}

/**
 * One group from the humans who hold its id.
 * @param id The group id.
 * @param members Those humans, at least one.
 * @returns The summary.
 */
function summarize(id: string, members: Human[]): GroupSummary {
  const memberIds = members.map((human) => human.id)
  const inGroup = new Set(memberIds)
  const listed = members.flatMap((human) => Object.keys(human.memory.group!.members))
  return {
    id,
    ...groupOrigin(id),
    home: { ...members[0]!.memory.group!.home },
    memberIds,
    staleBeliefs: listed.filter((other) => !inGroup.has(other)).length,
  }
}

/**
 * The groups of the living.
 * @param world The world to read.
 * @returns The groups and how many are in none, or undefined with communities off.
 */
export function summarizeGroups(world: WorldState): CommunitySummary | undefined {
  if (!world.config.communities) return undefined
  const byId = new Map<string, Human[]>()
  let ungrouped = 0
  for (const human of listHumans(world)) {
    const id = human.memory.group?.id
    if (id === undefined) ungrouped++
    else byId.set(id, [...(byId.get(id) ?? []), human])
  }
  const groups = [...byId].map(([id, members]) => summarize(id, members))
  groups.sort((a, b) => b.memberIds.length - a.memberIds.length || compareStrings(a.id, b.id))
  return { groups, ungrouped }
}
