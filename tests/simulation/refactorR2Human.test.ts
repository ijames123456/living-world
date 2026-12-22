import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { applyCommands } from '../../src/simulation/engine/commands'
import { POPULATION_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Archetype, Sex, SimEvent, WorldState } from '../../src/simulation/engine/types'
import { birthSystem } from '../../src/simulation/human/birth'
import { listHumans } from '../../src/simulation/selectors'
import { baseRegion } from '../../src/simulation/world/base'

/** FNV-1a, enough to notice any change in a run. */
function hash(text: string): string {
  let h = 0x811c9dc5
  for (const ch of text) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193)
  return (h >>> 0).toString(16)
}

/**
 * No golden run reaches `bear` or `addAdult` (0 calls in New Game seed 1 x 3000 ticks and the
 * default seed 7 x 1500), so these scenarios call them on purpose. Short times prove the
 * mechanics, as in birth.test.ts.
 */
const FAST = {
  ...POPULATION_CONFIG,
  adultAgeTicks: 100,
  lifespanTicks: 100_000,
  lifespanSpreadTicks: 50,
  founderExtraAgeTicks: 100,
  birthCooldownTicks: 50,
  birthAffinity: 3,
}

function fastWorld(seed: number): WorldState {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount: 6 }))
  sim.population = { ...FAST }
  delete sim.wolves
  return createWorld({ seed, sim })
}

/** Natural births in a running world: each child at its birth tick, and the world every `every` ticks. */
function naturalBirths(seed: number, ticks: number, every: number): string[] {
  const world = fastWorld(seed)
  const out: string[] = []
  for (let i = 1; i <= ticks; i++) {
    for (const e of tick(world).events) {
      if (e.type !== 'human.born') continue
      const child = world.humans[e.actors[0]!]!
      out.push(`${world.tick}:${child.life!.sex}:g${child.life!.generation}:${hash(JSON.stringify(child))}`)
    }
    if (i % every === 0) out.push(`@${i}:${listHumans(world).length}:${hash(JSON.stringify(world))}`)
  }
  return out
}

/**
 * One forced birth, as in birth.test.ts `couple`. Synthetic edit: one parent's generation is
 * raised so `Math.max` in `bear` takes the father's (a) or the mother's (b) side.
 */
function forcedBirth(seed: number, motherOlder: boolean): string[] {
  const world = fastWorld(seed)
  world.tick = 500
  const humans = listHumans(world)
  const mother = humans.find((h) => h.life!.sex === 'female')!
  const father = humans.find((h) => h.life!.sex === 'male')!
  mother.position = { x: 20, y: 20 }
  father.position = { x: 21, y: 20 }
  if (motherOlder) mother.life!.generation = 3
  else father.life!.generation = 2
  for (const [a, b] of [[mother, father], [father, mother]] as const) {
    a.memory.humans[b.id] = { lastSeenTick: 500, lastSeenPos: { ...b.position }, affinity: 15, familiarity: 0, lastInteractionTick: null }
  }
  for (const other of humans) if (other !== mother && other !== father) other.position = { x: 100, y: 100 }
  const events: SimEvent[] = []
  birthSystem(world, events)
  const child = world.humans[events[0]!.actors[0]!]!
  const out = [`born:${child.life!.sex}:g${child.life!.generation}:${hash(JSON.stringify(child))}:${hash(JSON.stringify(world))}`]
  for (let i = 0; i < 5; i++) tick(world)
  out.push(`+5:${hash(JSON.stringify(world))}`)
  return out
}

function freeTiles(world: WorldState, count: number): { x: number; y: number }[] {
  const { width } = world.map
  const region = baseRegion(world)
  const out: { x: number; y: number }[] = []
  for (let i = 0; i < region.length && out.length < count; i++) {
    if (region[i] && world.map.tiles[i] === 'grass') out.push({ x: i % width, y: Math.floor(i / width) })
  }
  return out
}

const COMBOS: [Sex, Archetype][] = [
  ['female', 'hunter'],
  ['male', 'explorer'],
  ['female', 'settler'],
  ['male', 'social'],
  ['female', 'caretaker'],
  ['male', 'loner'],
]

/** Every sex and archetype added through the Creator `add_human` command, one tick apart. */
function addAdults(seed: number): string[] {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount: 4 }))
  delete sim.wolves
  const world = createWorld({ seed, sim })
  for (let i = 0; i < 7; i++) tick(world)
  const tiles = freeTiles(world, 40)
  const out: string[] = []
  for (const [k, [sex, archetype]] of COMBOS.entries()) {
    const pos = tiles[(k * 7 + seed) % tiles.length]!
    const id = `human-${world.nextId}`
    const events: SimEvent[] = []
    const applied = applyCommands(world, [{ type: 'add_human', pos, sex, archetype }], events)
    const human = world.humans[id]!
    out.push(`${applied}:${id}:${hash(JSON.stringify(human))}:${hash(JSON.stringify(world))}:${hash(JSON.stringify(events))}`)
    tick(world)
  }
  for (let i = 0; i < 20; i++) tick(world)
  out.push(`+20:${hash(JSON.stringify(world))}`)
  return out
}

// Hashes taken on main 2685f6c before T-046 R2-2 split bear and addAdult.
describe('same seed after T-046 R2-2 (human)', () => {
  it.each([
    [4, ['@500:6:c594e876', '978:male:g2:329ac780', '@1000:7:4e6dab91', '1383:male:g2:3e20605c', '@1500:8:d431ed8e', '1665:female:g2:f34b735a', '1999:male:g2:65a3aafa', '@2000:10:3efa8ece', '2074:male:g2:7320f2b8', '@2500:11:28c2ef14']],
    [5, ['@500:6:efe6da7', '@1000:6:af8ae195', '1057:male:g2:327e1685', '@1500:7:a6aaa45', '1838:male:g2:3c467839', '1921:female:g2:e95c4752', '@2000:9:6b7792e7', '@2500:9:2d3ba9d5']],
  ])('seed %i gives the same natural births (bear)', { timeout: 120_000 }, (seed, expected) => {
    expect(naturalBirths(seed, 2500, 500)).toEqual(expected)
  })

  it.each([
    [1, false, ['born:female:g3:43fa0500:8ee069d7', '+5:9dc25dfc']],
    [1, true, ['born:female:g4:70dd9687:20f910be', '+5:c531419f']],
    [2, false, ['born:male:g3:b64b75de:c0408741', '+5:3d20e82f']],
    [2, true, ['born:male:g4:7d521f1:a4a1cab8', '+5:71a8871c']],
    [3, false, ['born:male:g3:f5e02f8b:c6ef06', '+5:4a33c2c6']],
    [3, true, ['born:male:g4:11c4be4:aad15fb7', '+5:f396ada9']],
  ])('seed %i (mother older: %s) gives the same forced birth (bear)', (seed, motherOlder, expected) => {
    expect(forcedBirth(seed, motherOlder)).toEqual(expected)
  })

  it.each([
    [1, ['1:human-209:cb82fd6a:fca8c394:14cf421a', '1:human-210:288c6643:eaa06bd8:a72bd8b7', '1:human-211:5ef9b52a:4f8b72bf:1eaa80ed', '1:human-212:fca7dbc5:3cb60f6b:a5f65b9d', '1:human-213:32f9e491:fb457a5b:d6c6c1bb', '1:human-214:c16e02e6:f49926ca:b64dc3b1', '+20:ade3135d']],
    [2, ['1:human-207:cfacf586:78b0a2d8:ba21d185', '1:human-208:2edc5a86:a38a961e:d678b413', '1:human-209:83a82727:b594b8bf:48c37b0', '1:human-210:5aeb2e4b:1be8fd0a:5dfd5e55', '1:human-211:585befef:33a67835:c5c759af', '1:human-212:bdf84cb0:6fa4fbf6:494b847a', '+20:1db7cf1b']],
    [3, ['1:human-220:a7d7f095:8abaa876:96dbc1e7', '1:human-221:a0c572bf:7ad3c371:5019dc4a', '1:human-222:2ebe5558:aec21c44:bc00deda', '1:human-223:1ead32e5:c6dad6f5:41fd6701', '1:human-224:36581203:6fc57c31:7099efa3', '1:human-225:21068d3e:53780710:8f7aba59', '+20:3ee33c4']],
  ])('seed %i gives the same Creator-added adults (addAdult)', (seed, expected) => {
    expect(addAdults(seed)).toEqual(expected)
  })
})
