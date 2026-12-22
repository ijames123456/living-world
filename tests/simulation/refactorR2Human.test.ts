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
// D-092 (letter names) retook them: with number names put back, the old ones still pass.
describe('same seed after T-046 R2-2 (human)', () => {
  it.each([
    [4, ['@500:6:8fbca7d6', '978:male:g2:8316a6b0', '@1000:7:ea03f551', '1383:male:g2:a956040c', '@1500:8:7d1a192e', '1665:female:g2:372676ea', '1999:male:g2:6c6312b1', '@2000:10:6ae7cb56', '2074:male:g2:17f72c21', '@2500:11:20b4e61e']],
    [5, ['@500:6:dac6e9a7', '@1000:6:379b9295', '1057:male:g2:7c0b4f5', '@1500:7:42e3e1e5', '1838:male:g2:5a95e809', '1921:female:g2:39bd9ec2', '@2000:9:68206d47', '@2500:9:d6c0295']],
  ])('seed %i gives the same natural births (bear)', { timeout: 120_000 }, (seed, expected) => {
    expect(naturalBirths(seed, 2500, 500)).toEqual(expected)
  })

  it.each([
    [1, false, ['born:female:g3:a73ee270:7130fb7', '+5:d9fd133c']],
    [1, true, ['born:female:g4:8b202db7:95a3b9fe', '+5:fccbaf9f']],
    [2, false, ['born:male:g3:635b7eae:db07d901', '+5:dbc2862f']],
    [2, true, ['born:male:g4:d48ad801:733ac718', '+5:9946dc7c']],
    [3, false, ['born:male:g3:a9a5e55b:6cae0c66', '+5:ff806586']],
    [3, true, ['born:male:g4:ee43e1f4:58696b7', '+5:69976609']],
  ])('seed %i (mother older: %s) gives the same forced birth (bear)', (seed, motherOlder, expected) => {
    expect(forcedBirth(seed, motherOlder)).toEqual(expected)
  })

  it.each([
    [1, ['1:human-209:38dadc1a:260b5bd4:14cf421a', '1:human-210:a5b52913:c897e038:a72bd8b7', '1:human-211:652ebb1a:b64386df:1eaa80ed', '1:human-212:85c746b5:bab080b:a5f65b9d', '1:human-213:735bfd41:60e07d5b:d6c6c1bb', '1:human-214:15201d5:95c56f18:b64dc3b1', '+20:f3e85d47']],
    [2, ['1:human-207:115ef96:fa6c24f8:ba21d185', '1:human-208:d0c7a856:862624be:d678b413', '1:human-209:767c8b97:9fa0ee1f:48c37b0', '1:human-210:75cfbbfb:c9b94a:5dfd5e55', '1:human-211:8a213b3f:2aaeca75:c5c759af', '1:human-212:843db557:9335e05a:494b847a', '+20:55bdf6dd']],
    [3, ['1:human-220:2cf27a45:1de415f6:96dbc1e7', '1:human-221:4b9ded6f:274ee5f1:5019dc4a', '1:human-222:189ba348:1d81f664:bc00deda', '1:human-223:a51e3295:87838395:41fd6701', '1:human-224:1ce9dab3:9c266f51:7099efa3', '1:human-225:bd8b3eb5:3d3188ac:8f7aba59', '+20:6cba59ce']],
  ])('seed %i gives the same Creator-added adults (addAdult)', (seed, expected) => {
    expect(addAdults(seed)).toEqual(expected)
  })
})
