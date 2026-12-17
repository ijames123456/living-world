/** Seeded random Creator commands and a replay of a Creator log (V2.1, D-078). Test code only. */
import { normalizeOptions, PRESETS, toSimConfig } from '../../src/app/newGameOptions'
import { createRng, nextInt, type RngState } from '../../src/shared/rng/rng'
import type { TilePos } from '../../src/shared/utils/grid'
import { applyCommands, validateCommand } from '../../src/simulation/engine/commands'
import { DEFAULT_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Command, CreatorLog, NeedKind, Traits, WorldState } from '../../src/simulation/engine/types'
import { listHumans, listResources } from '../../src/simulation/selectors'
import { baseRegion } from '../../src/simulation/world/base'

export const CONFIGS: [string, SimConfig][] = [
  ['default', DEFAULT_CONFIG],
  ['New Game', noWolves(toSimConfig(normalizeOptions({ ...PRESETS.normal })))],
]

/** The command scripts and fuzz runs are not about wolves (T-043 C4). */
function noWolves(sim: SimConfig): SimConfig {
  delete sim.wolves
  return sim
}

const NEEDS: NeedKind[] = ['hunger', 'thirst', 'energy', 'social']
const TRAITS: (keyof Traits)[] = [
  'curiosity',
  'sociability',
  'diligence',
  'caution',
  'courage',
  'generosity',
  'patience',
]

function pick<T>(rng: RngState, items: readonly T[]): T {
  return items[nextInt(rng, 0, items.length - 1)]!
}

function randomPos(rng: RngState, world: WorldState): TilePos {
  const { width } = world.map
  const open = baseRegion(world).flatMap((reached, index) => (reached ? [index] : []))
  const index = pick(rng, open)
  return { x: index % width, y: Math.floor(index / width) }
}

const MAKERS: ((rng: RngState, world: WorldState) => Command)[] = [
  (rng, world) => ({
    type: 'place_food',
    pos: randomPos(rng, world),
    amount: nextInt(rng, 0, world.config.foodCapacity),
  }),
  (rng, world) => {
    const bush = pick(rng, listResources(world).filter((resource) => resource.kind === 'food'))
    return { type: 'set_food', resourceId: bush.id, amount: nextInt(rng, 0, bush.capacity) }
  },
  (rng, world) => ({ type: 'move_human', humanId: pick(rng, listHumans(world)).id, pos: randomPos(rng, world) }),
  (rng, world) => ({
    type: 'set_need',
    humanId: pick(rng, listHumans(world)).id,
    need: pick(rng, NEEDS),
    value: nextInt(rng, 0, 100),
  }),
  (rng, world) => ({
    type: 'set_trait',
    humanId: pick(rng, listHumans(world)).id,
    trait: pick(rng, TRAITS),
    value: nextInt(rng, 0, 100) / 100,
  }),
]

/** One command the world accepts now. */
export function randomCommand(rng: RngState, world: WorldState): Command {
  for (let attempt = 0; attempt < 100; attempt++) {
    const command = pick(rng, MAKERS)(rng, world)
    if (validateCommand(world, command) === null) return command
  }
  throw new Error('no valid command in 100 attempts')
}

/** A run with one random command before every `every`th tick, and one after the last tick. */
export function liveRun(
  seed: number,
  sim: SimConfig,
  options: { ticks: number; every: number; onTick?: (world: WorldState) => void },
): WorldState {
  const world = createWorld({ seed, sim })
  const rng = createRng(seed)
  for (let n = 0; n < options.ticks; n++) {
    if (n % options.every === 0) applyCommands(world, [randomCommand(rng, world)], [])
    tick(world)
    options.onTick?.(world)
  }
  applyCommands(world, [randomCommand(rng, world)], [])
  return world
}

/** Rebuilds a world from its seed, config and log. Only for a log that started at tick 0. */
export function replay(seed: number, sim: SimConfig, log: CreatorLog, ticks: number): WorldState {
  if (log.since !== 0) throw new Error('the log did not start at tick 0')
  const world = createWorld({ seed, sim })
  const at = (n: number) => log.records.filter((record) => record.tick === n).map((record) => record.command)
  for (let n = 0; n < ticks; n++) tick(world, at(n))
  applyCommands(world, at(ticks), [])
  return world
}
