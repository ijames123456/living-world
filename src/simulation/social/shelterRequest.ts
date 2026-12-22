/**
 * The host's answer to a request to rest in a shelter (docs/architecture/SHELTER_ACCESS.md 9.3).
 * World truth decides, as in `advanceShare`. No random draw is made: the same state gives the
 * same answer.
 */
import type { Human, SimEvent, WorldState } from '../engine/types'
import { knowHuman, remember } from '../memory/memory'
import { createShelterAccess } from '../world/shelterAccess'
import { compareIds } from './pairs'

/**
 * Called once when a conversation `requester` started with `host` ran to its end. Does nothing
 * when the requester asked for no shelter, when the shelter or the host's right to grant it is
 * gone, or when the requester may already rest there. Otherwise the host reads its own memory of
 * the requester, which this conversation has just updated: it grants at both thresholds and
 * refuses below either. A grant clears `refusedTick` on the requester's memory of the shelter,
 * and a refusal sets it.
 * @param world The world; a grant updates the shelter's guest list, dropping guests no longer alive. Without shelter access rules nothing happens.
 * @param requester The human who asked; its memory gets the answer.
 * @param host The human who answers; its memory gets the answer.
 * @param events Receives `human.shelter_granted` or `human.shelter_refused`.
 */
export function answerShelterRequest(world: WorldState, requester: Human, host: Human, events: SimEvent[]): void {
  const shelterId = requester.activity.askShelterId
  if (shelterId === undefined) return
  const access = createShelterAccess(world)
  const shelter = world.structures[shelterId]
  if (access === null || shelter === undefined) return
  if (!access.mayGrant(host.id, shelter) || access.mayRest(requester.id, shelter)) return

  const { tick, config } = world
  const { grantMinAffinity, grantMinFamiliarity } = config.shelterAccess!
  const known = knowHuman(host.memory, requester.id, tick, requester.position)
  const granted = known.affinity >= grantMinAffinity && known.familiarity >= grantMinFamiliarity
  const place = requester.memory.places[shelterId]
  if (granted) {
    const living = (shelter.guestIds ?? []).filter((id) => id in world.humans)
    shelter.guestIds = [...living.filter((id) => id !== requester.id), requester.id].sort(compareIds)
    if (place !== undefined) delete place.refusedTick
  } else if (place !== undefined) {
    place.refusedTick = tick
  }
  const [hostType, requesterType] = granted ? (['granted_shelter', 'was_granted_shelter'] as const) : (['refused_shelter', 'was_refused_shelter'] as const)
  remember(host.memory, { tick, type: hostType, withId: requester.id, placeId: shelterId }, config.experienceCapacity)
  remember(requester.memory, { tick, type: requesterType, withId: host.id, placeId: shelterId }, config.experienceCapacity)
  events.push({
    tick,
    type: granted ? 'human.shelter_granted' : 'human.shelter_refused',
    actors: [host.id, requester.id],
    data: { shelterId },
  })
}
