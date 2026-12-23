/**
 * Trait drift (D-091, `docs/architecture/V2_TRAIT_DRIFT.md`): what happens to a human shifts its
 * `personality` away from `innate`, within a limit, and each day part of the shift returns. It
 * draws no random numbers. A human without `innate` (drift off) is never touched.
 */
import { listHumans } from '../selectors'
import type { TraitDriftConfig } from '../engine/config'
import type { Human, NeedKind, SimEvent, Traits, WorldState } from '../engine/types'
import { TICKS_PER_DAY } from './life'

type Delta = Partial<Traits>
type Change = [humanId: string, delta: Delta]
type Rules = { [T in SimEvent['type']]?: (event: Extract<SimEvent, { type: T }>) => Change[] }

const NEED_DELTAS: Partial<Record<NeedKind, Delta>> = {
  hunger: { generosity: -0.02, caution: 0.02 },
  thirst: { caution: 0.03, curiosity: -0.02 },
}

/**
 * The change to the first actor of an event.
 *
 * @param actors - The actors of the event.
 * @param delta - What that human's traits gain or lose.
 * @returns The one change.
 */
function self(actors: string[], delta: Delta): Change[] {
  return [[actors[0]!, delta]]
}

const RULES: Rules = {
  /**
   * A hunt raises courage and diligence.
   *
   * @param event - The hunt; its first actor is changed.
   * @returns One change.
   */
  'human.hunted': ({ actors }) => self(actors, { courage: 0.03, diligence: 0.01 }),
  /**
   * An attack lowers courage and raises caution.
   *
   * @param event - The attack; its first actor is changed.
   * @returns One change.
   */
  'human.attacked': ({ actors }) => self(actors, { courage: -0.06, caution: 0.06 }),
  /**
   * A critical need changes traits as `NEED_DELTAS` says; energy and social change nothing.
   *
   * @param event - The need; its first actor is changed.
   * @returns One change, with an empty delta for a need without a rule.
   */
  'human.need_critical': ({ actors, data }) => self(actors, NEED_DELTAS[data.need] ?? {}),
  /**
   * Sharing food raises the generosity of both, the second actor more.
   *
   * @param event - The share, with two actors.
   * @returns Two changes.
   */
  'human.shared_food': ({ actors }) => [
    [actors[0]!, { generosity: 0.02 }],
    [actors[1]!, { generosity: 0.03 }],
  ],
  /**
   * A conversation lowers the sociability of a side whose affinity change is negative, otherwise raises it.
   *
   * @param event - The conversation; actors and affinity changes are in the same order.
   * @returns One change per affinity change.
   */
  'human.conversed': ({ actors, data }) =>
    data.affinityChange.map((change, side): Change => [actors[side]!, { sociability: change < 0 ? -0.02 : 0.025 }]),
  /**
   * Being refused lowers sociability; actors[1] is the one refused.
   *
   * @param event - The decline.
   * @returns One change.
   */
  'human.declined': ({ actors }) => [[actors[1]!, { sociability: -0.045 }]],
  /**
   * Building raises patience and diligence.
   *
   * @param event - The build; its first actor is changed.
   * @returns One change.
   */
  'structure.built': ({ actors }) => self(actors, { patience: 0.05, diligence: 0.03 }),
  /**
   * Finding a place empty lowers patience.
   *
   * @param event - The find; its first actor is changed.
   * @returns One change.
   */
  'human.found_empty': ({ actors }) => self(actors, { patience: -0.015 }),
  /**
   * A discovery other than food raises curiosity. Food is found too often: it would swamp curiosity.
   *
   * @param event - The discovery; its first actor is changed.
   * @returns One change, or none for food.
   */
  'human.discovered': ({ actors, data }) => (data.what === 'food' ? [] : self(actors, { curiosity: 0.02 })),
  /**
   * A birth raises the caution of both parents; actors are [child, mother, father].
   *
   * @param event - The birth.
   * @returns One change for each actor after the child.
   */
  'human.born': ({ actors }) => actors.slice(1).map((id): Change => [id, { caution: 0.06 }]),
}

/**
 * What one event changes.
 *
 * @param event - Any simulation event.
 * @returns The changes, empty when no rule reads this event.
 */
function changesFor(event: SimEvent): Change[] {
  const rule = RULES[event.type] as ((event: SimEvent) => Change[]) | undefined
  return rule ? rule(event) : []
}

/**
 * Sets one trait to its birth value plus a shift, within the shift limit and 0..1.
 *
 * @param human - A human with `innate`.
 * @param trait - Which trait.
 * @param shift - The wanted distance from the birth value.
 * @param maxShift - The limit of that distance.
 */
function setShift(human: Human, trait: keyof Traits, shift: number, maxShift: number): void {
  const limited = Math.min(maxShift, Math.max(-maxShift, shift))
  human.personality[trait] = Math.min(1, Math.max(0, human.innate![trait] + limited))
}

/**
 * Adds one rule's changes to a human. A push away from `innate` weakens near the limit; a push
 * back applies in full.
 *
 * @param human - A human with `innate`.
 * @param delta - The rule's changes, before `gain`.
 * @param config - The drift settings.
 */
function push(human: Human, delta: Delta, config: TraitDriftConfig): void {
  for (const [trait, amount] of Object.entries(delta) as [keyof Traits, number][]) {
    const shift = human.personality[trait] - human.innate![trait]
    const outward = shift === 0 || Math.sign(shift) === Math.sign(amount)
    const scale = outward ? 1 - Math.abs(shift) / config.maxShift : 1
    setShift(human, trait, shift + amount * config.gain * scale, config.maxShift)
  }
}

/**
 * Returns `dailyReturn` of every shift of every human.
 *
 * @param world - The world, drift on.
 * @param config - The drift settings.
 */
function returnToInnate(world: WorldState, config: TraitDriftConfig): void {
  for (const human of listHumans(world)) {
    for (const trait of Object.keys(human.innate!) as (keyof Traits)[]) {
      const shift = human.personality[trait] - human.innate![trait]
      if (shift !== 0) setShift(human, trait, shift * (1 - config.dailyReturn), config.maxShift)
    }
  }
}

/**
 * Applies the daily return, then this tick's events. Does nothing when drift is off.
 *
 * @param world - The world after every other system has run.
 * @param events - The events of this tick, without those of Creator commands: live play applies
 * commands outside `tick`, so reading them would make a replay differ.
 */
export function traitDriftSystem(world: WorldState, events: readonly SimEvent[]): void {
  const config = world.config.traitDrift
  if (!config) return
  if (world.tick % TICKS_PER_DAY === 0) returnToInnate(world, config)
  for (const event of events) {
    for (const [id, delta] of changesFor(event)) {
      // A human that died this tick is gone.
      const human = world.humans[id]
      if (human) push(human, delta, config)
    }
  }
}
