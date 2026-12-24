import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { buildAnchors } from '../../src/simulation/ai/buildTargets'
import type { DecisionInput } from '../../src/simulation/ai/decide'
import { COMMUNITIES_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human } from '../../src/simulation/engine/types'
import { homeArea, homeShelter, settledHome } from '../../src/simulation/memory/memory'
import { listHumans } from '../../src/simulation/selectors'
import { factCandidates } from '../../src/simulation/social/knowledge'
import { toIndex, type TilePos } from '../../src/shared/utils/grid'

// V3_COMMUNITIES.md section 5. ai.roamRadius is 15.

const HOME = { x: 30, y: 30 }
const NEAR = { x: 36, y: 30 }
const FAR = { x: 5, y: 5 }

function scene(): { config: SimConfig; human: Human; map: ReturnType<typeof createWorld>['map'] } {
  const config = toSimConfig(normalizeOptions({ seed: 5 }))
  config.communities = { ...COMMUNITIES_CONFIG, settle: true }
  const world = createWorld({ seed: 5, sim: config })
  const human = listHumans(world)[0]!
  const { memory } = human
  memory.tiles.fill(null)
  memory.places = {}
  memory.origin = FAR
  memory.group = { id: 'g', sinceTick: 0, home: { ...HOME }, members: {} }
  see(human, world.map, HOME, 'grass')
  return { config: world.config, human, map: world.map }
}

type Scene = ReturnType<typeof scene>

function see(human: Human, map: Scene['map'], pos: TilePos, tile: 'grass' | 'structure'): void {
  human.memory.tiles[toIndex(map, pos)] = tile
}

function shelter(human: Human, id: string, pos: TilePos): void {
  human.memory.places[id] = { kind: 'shelter', pos, size: 2, lastSeenTick: 0 }
}

function home({ config, human, map }: Scene, from: TilePos = FAR) {
  return homeArea(human.memory, map, from, settledHome(human.memory, map, config))
}

describe('settling near the group', () => {
  it('takes the group home as home, over the birthplace', () => {
    expect(home(scene())).toEqual({ pos: HOME, size: 1 })
  })

  it('takes the known shelter nearest the group home, wherever the human stands', () => {
    const s = scene()
    shelter(s.human, 'far', FAR)
    shelter(s.human, 'near', NEAR)
    shelter(s.human, 'nearer', { x: 32, y: 30 })
    expect(home(s)).toEqual({ pos: { x: 32, y: 30 }, size: 2 })
  })

  it('has no home shelter when every known one lies outside the roam radius', () => {
    const s = scene()
    shelter(s.human, 'far', FAR)
    expect(homeShelter(s.human.memory, s.map, FAR, settledHome(s.human.memory, s.map, s.config))).toBeNull()
    expect(home(s)).toEqual({ pos: HOME, size: 1 })
  })

  it('takes the nearest grass when the group home was built over', () => {
    const s = scene()
    see(s.human, s.map, HOME, 'structure')
    see(s.human, s.map, { x: 31, y: 30 }, 'grass')
    expect(home(s)).toEqual({ pos: { x: 31, y: 30 }, size: 1 })
  })

  it.each<[string, (s: Scene) => void]>([
    ['the human never saw the tile', ({ human, map }) => (human.memory.tiles[toIndex(map, HOME)] = null)],
    ['settle is off', ({ config }) => (config.communities!.settle = false)],
    ['communities are off', ({ config }) => delete config.communities],
    ['the human is in no group', ({ human }) => delete human.memory.group],
  ])('keeps the old home when %s', (_, spoil) => {
    const s = scene()
    spoil(s)
    expect(settledHome(s.human.memory, s.map, s.config)).toBeUndefined()
    expect(home(s)).toEqual({ pos: FAR, size: 1 })
  })

  it.each<[boolean, TilePos]>([
    [true, HOME],
    [false, FAR],
  ])('anchors a build at the group home when settle is %s', (settle, anchor) => {
    const { config, human, map } = scene()
    config.communities!.settle = settle
    human.needs.energy = 0
    const input = {
      self: human,
      memory: human.memory,
      config,
      tick: 0,
      percepts: { map },
    } as unknown as DecisionInput
    expect(buildAnchors(input)).toEqual([anchor])
  })
})

describe('telling about water while settled', () => {
  it('tells the drinking spot nearest the group home, not the one nearest the speaker', () => {
    const s = scene()
    const { memory } = s.human
    for (const x of [31, 6]) {
      const y = x === 31 ? 30 : 5
      see(s.human, s.map, { x, y }, 'grass')
      memory.tiles[toIndex(s.map, { x: x + 1, y })] = 'water'
    }
    const water = () =>
      factCandidates(memory, s.map, FAR, 0, s.config.social.knowledge, settledHome(memory, s.map, s.config)).find(
        (c) => c.kind === 'water',
      )?.pos
    expect(water()).toEqual({ x: 31, y: 30 })
    s.config.communities!.settle = false
    expect(water()).toEqual({ x: 6, y: 5 })
  })
})
