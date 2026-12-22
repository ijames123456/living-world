import { interruptConversation } from '../social/conversation'
import { listHumans } from '../selectors'
import type { DeathCause, Human, SimEvent, WorldState } from '../engine/types'

export const TICKS_PER_DAY = 1440 // Same as `ageInDays` in `ui/time.ts`.

/**
 * Takes a human out of the world: ends its conversation, closes its record and reports the
 * death. Reports `world.extinct` when it was the last one (v2.2, D-081).
 * @param world The world; ending a conversation draws from `world.rng`.
 * @param id The human to remove; an unknown id does nothing.
 * @param cause Cause of death.
 * @param events Receives the conversation events, `human.died` and `world.extinct`.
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

/**
 * HP lost this tick and what caused it. Hunger and thirst at zero drain HP; with both, thirst is the cause (design 3.4).
 * @param human The human.
 * @param drain HP lost per tick to hunger and to thirst.
 * @returns The HP to lose, and the cause or null when neither need is at zero.
 */
function drainOf(human: Human, drain: { hunger: number; thirst: number }): { loss: number; cause: 'hunger' | 'thirst' | null } {
  const { needs } = human
  let loss = 0
  let cause: 'hunger' | 'thirst' | null = null
  if (needs.hunger <= 0) {
    loss += drain.hunger
    cause = 'hunger'
  }
  if (needs.thirst <= 0) {
    loss += drain.thirst
    cause = 'thirst'
  }
  return { loss, cause }
}

/**
 * Removes humans past their lifespan, drains or restores HP, and removes those left at 0 HP.
 * @param world The world; HP and `lastHarm` change and the dead are removed. Nothing happens without a population.
 * @param events Receives what each removal emits.
 */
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
    const { loss, cause } = drainOf(human, drain)
    if (cause) life.lastHarm = cause
    if (loss > 0) life.hp -= loss
    else life.hp = Math.min(config.hp.max, life.hp + config.hp.regen)
    if (life.hp <= 0) removeHuman(world, human.id, cause ?? life.lastHarm ?? 'hunger', events)
  }
}
