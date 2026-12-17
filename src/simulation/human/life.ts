import { interruptConversation } from '../social/conversation'
import { listHumans } from '../selectors'
import type { DeathCause, Human, SimEvent, WorldState } from '../engine/types'

const TICKS_PER_DAY = 1440

/**
 * Takes a human out of the world: ends its conversation, closes its record and reports the
 * death. Reports `world.extinct` when it was the last one (v2.2, D-081).
 */
export function removeHuman(world: WorldState, id: string, cause: DeathCause, events: SimEvent[]): void {
  const human = world.humans[id]
  if (!human) return
  interruptConversation(world, human, events)
  const record = world.population?.records[id]
  if (record) {
    record.diedTick = world.tick
    record.cause = cause
  }
  const bornTick = human.life?.bornTick ?? 0
  events.push({
    tick: world.tick,
    type: 'human.died',
    actors: [id],
    data: { cause, ageDays: Math.floor((world.tick - bornTick) / TICKS_PER_DAY) },
  })
  delete world.humans[id]
  if (Object.keys(world.humans).length === 0) {
    events.push({ tick: world.tick, type: 'world.extinct', actors: [], data: {} })
  }
}

/** Hunger and thirst at zero drain HP; with both, thirst is the cause (design 3.4). */
function harm(human: Human, drain: { hunger: number; thirst: number }): number {
  const { life, needs } = human
  let loss = 0
  if (needs.hunger <= 0) {
    loss += drain.hunger
    life!.lastHarm = 'hunger'
  }
  if (needs.thirst <= 0) {
    loss += drain.thirst
    life!.lastHarm = 'thirst'
  }
  return loss
}

function causeOf(human: Human): DeathCause {
  return human.life?.lastHarm ?? 'hunger'
}

/** Ages every human, drains or restores HP and removes those who die. */
export function lifeSystem(world: WorldState, events: SimEvent[]): void {
  const config = world.config.population
  if (!config || !world.population) return
  const drain = { hunger: config.hp.hungerDrain, thirst: config.hp.thirstDrain }
  for (const human of listHumans(world)) {
    const life = human.life
    if (!life) continue
    if (world.tick - life.bornTick >= life.lifespan) {
      removeHuman(world, human.id, 'old_age', events)
      continue
    }
    const loss = harm(human, drain)
    if (loss > 0) life.hp -= loss
    else life.hp = Math.min(config.hp.max, life.hp + config.hp.regen)
    if (life.hp <= 0) removeHuman(world, human.id, causeOf(human), events)
  }
}
