import { groupOrigin, summarizeGroups } from '../simulation/communityView'
import type { Human, WorldState } from '../simulation/engine/types'
import { getHeard, getKnowledge, getRelationships, listHumans } from '../simulation/selectors'
import { summarizeWorld } from '../simulation/worldStatus'
import type { GroupView, HumanView, Snapshot } from './storeTypes'

/** The part of a snapshot that the store knows and the world does not. */
export type AppPart = Pick<
  Snapshot,
  | 'paused'
  | 'speed'
  | 'effectiveSpeed'
  | 'selectedHumanId'
  | 'tool'
  | 'newcomer'
  | 'tileProblem'
  | 'bush'
  | 'following'
  | 'zoom'
  | 'events'
>

/**
 * Maps human ids to names, for the living and for the recorded dead.
 *
 * @param world - The world to read.
 * @returns The names keyed by human id.
 */
function nameMap(world: WorldState): Record<string, string> {
  const names: Record<string, string> = {}
  for (const record of Object.values(world.population?.records ?? {})) names[record.id] = record.name
  for (const human of listHumans(world)) names[human.id] = human.identity.name
  return names
}

/**
 * Copies the group a human believes it is in.
 *
 * @param human - The human to read.
 * @returns The belief, or null when it is in no group.
 */
function groupView(human: Human): GroupView | null {
  const group = human.memory.group
  if (!group) return null
  return { ...groupOrigin(group.id), sinceTick: group.sinceTick, memberIds: Object.keys(group.members) }
}

/**
 * Copies one human into what the UI shows.
 *
 * @param world - The world the human lives in.
 * @param human - The human to copy.
 * @returns The view, without raw memory.
 */
function humanView(world: WorldState, human: Human): HumanView {
  const rest: Omit<Human, 'memory'> & { memory?: Human['memory'] } = { ...human }
  delete rest.memory
  return {
    ...structuredClone(rest),
    knowledge: getKnowledge(human),
    heard: getHeard(world, human),
    ...(world.config.communities && { group: groupView(human) }),
    relationships: getRelationships(world, human),
    experiences: structuredClone(human.memory.experiences),
  }
}

/**
 * Copies the state the UI shows into a new snapshot.
 *
 * @param world - The world to copy from.
 * @param app - The store's own state: clock, selection, tool and events.
 * @returns The snapshot; the world data in it is a copy, not a reference.
 */
export function buildSnapshot(world: WorldState, app: AppPart): Snapshot {
  const communities = summarizeGroups(world)
  return {
    seed: world.seed,
    tick: world.tick,
    paused: app.paused,
    speed: app.speed,
    effectiveSpeed: app.effectiveSpeed,
    humans: listHumans(world).map((human) => humanView(world, human)),
    records: structuredClone(world.population?.records ?? {}),
    names: nameMap(world),
    hpMax: world.config.population?.hp.max ?? 100,
    ...(world.config.wolves && { alarmTicks: world.config.wolves.alarmTicks }),
    selectedHumanId: app.selectedHumanId,
    tool: app.tool,
    newcomer: { ...app.newcomer },
    tileProblem: app.tileProblem,
    bush: app.bush,
    following: app.following,
    zoom: app.zoom,
    events: [...app.events],
    worldStatus: summarizeWorld(world),
    ...(communities && { communities }),
  }
}
