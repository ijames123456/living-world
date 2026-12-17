import { nextInt, type RngState } from '../../../shared/rng/rng'
import { manhattan, neighbors4, toIndex, type TilePos } from '../../../shared/utils/grid'
import { idle } from '../../human/activity'
import { removeHuman } from '../../human/life'
import { remember } from '../../memory/memory'
import { listHumans, listStructures, listWolves } from '../../selectors'
import { contains } from '../../world/structures'
import { restsOutdoors } from '../../world/workSpots'
import type { WolfConfig } from '../config'
import type { Human, SimEvent, Structure, Wolf, WorldState } from '../types'

/** What one wolf move needs to know, built once per move tick. */
interface Pack {
  world: WorldState
  config: WolfConfig
  rng: RngState
  structures: Structure[]
  /** Humans that were fair game when the move began, in id order. Checked again before use. */
  targets: Human[]
  events: SimEvent[]
}

/**
 * Wolves (T-043 C4): once every `moveEveryTicks` ticks each wolf, in id order, does one thing. A
 * hungry wolf beside a human resting outdoors bites it; else it steps towards the nearest such
 * human within `senseRadius`; else, like a deer, it steps at random or stays. Only the wolf
 * stream is drawn from, and only for the random step.
 */
export function wolfSystem(world: WorldState, events: SimEvent[]): void {
  const config = world.config.wolves
  const rng = world.wolfRng
  if (!config || !rng || !world.population || world.tick % config.moveEveryTicks !== 0) return
  const wolves = listWolves(world)
  if (wolves.length === 0) return
  const pack: Pack = { world, config, rng, structures: listStructures(world), targets: [], events }
  pack.targets = listHumans(world).filter((human) => isFairGame(pack, human))
  for (const wolf of wolves) moveWolf(pack, wolf)
}

/**
 * A live human resting outdoors that has not been bitten within `humanCooldownTicks`. A human
 * just bitten has stopped resting, so two wolves never bite the same human on one tick.
 */
function isFairGame({ world, config }: Pack, human: Human): boolean {
  const life = human.life
  if (!life || world.humans[human.id] !== human || !restsOutdoors(human)) return false
  return world.tick - (life.lastAttackedTick ?? -Infinity) >= config.humanCooldownTicks
}

function moveWolf(pack: Pack, wolf: Wolf): void {
  const { world } = pack
  const hungry = world.tick >= wolf.satedUntil
  if (hungry) {
    const prey = pack.targets.find((human) => manhattan(world.map, wolf.pos, human.position) === 1 && isFairGame(pack, human))
    if (prey) {
      bite(pack, wolf, prey)
      return
    }
    const chased = nearestPrey(pack, wolf)
    if (chased) {
      chaseStep(pack, wolf, chased)
      return
    }
  }
  randomStep(pack, wolf)
}

/** The nearest fair game within `senseRadius` orthogonal steps; ties go to the smaller id. */
function nearestPrey(pack: Pack, wolf: Wolf): Human | null {
  const { world, config } = pack
  let best: { human: Human; d: number } | null = null
  for (const human of pack.targets) {
    const d = manhattan(world.map, wolf.pos, human.position)
    if (d > config.senseRadius || (best && d >= best.d) || !isFairGame(pack, human)) continue
    best = { human, d }
  }
  return best?.human ?? null
}

/** Grass outside every shelter: where deer and wolves may stand. */
function canStand({ world, structures }: Pack, pos: TilePos): boolean {
  return world.map.tiles[toIndex(world.map, pos)] === 'grass' && !structures.some((s) => contains(s, pos))
}

/**
 * One step to the neighbour nearest the prey (`neighbors4` order breaks ties), when it is nearer
 * than the wolf is now. A wolf standing on the prey's own tile steps off it, to bite on its next
 * move. No random draw.
 */
function chaseStep(pack: Pack, wolf: Wolf, prey: Human): void {
  const { map } = pack.world
  const here = manhattan(map, wolf.pos, prey.position)
  let best: { pos: TilePos; d: number } | null = null
  for (const pos of neighbors4(map, wolf.pos)) {
    if (!canStand(pack, pos)) continue
    const d = manhattan(map, pos, prey.position)
    if (!best || d < best.d) best = { pos, d }
  }
  if (best && (best.d < here || here === 0)) wolf.pos = best.pos
}

/** As a deer: a neighbouring standing tile, or one past the last means stay. */
function randomStep(pack: Pack, wolf: Wolf): void {
  const steps = neighbors4(pack.world.map, wolf.pos).filter((pos) => canStand(pack, pos))
  const next = steps[nextInt(pack.rng, 0, steps.length)]
  if (next) wolf.pos = next
}

/** The bite: HP lost, the rest ends, the human remembers it, and the wolf is sated. */
function bite({ world, config, events }: Pack, wolf: Wolf, human: Human): void {
  const life = human.life!
  const { tick } = world
  life.hp -= world.config.population!.hp.wolfDamage
  life.lastHarm = 'wolf'
  life.lastAttackedTick = tick
  human.activity = idle(tick)
  remember(human.memory, { tick, type: 'attacked', withId: wolf.id }, world.config.experienceCapacity)
  events.push({ tick, type: 'human.attacked', actors: [human.id], data: { wolfId: wolf.id, hp: life.hp } })
  wolf.satedUntil = tick + config.satedTicks
  if (life.hp <= 0) removeHuman(world, human.id, 'wolf', events)
}
