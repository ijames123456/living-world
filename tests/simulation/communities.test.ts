import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { restoreWorld } from '../../src/app/saveGame'
import { saveFile } from '../../src/app/saveSchema'
import { COMMUNITIES_CONFIG, type SimConfig } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { SimEvent, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'
import { liveRun, replay } from './commandScript'

/** Lower thresholds and quicker reviews than New Game would use, so a short run shows every change. */
function eagerSim(seed: number, humanCount = 10): SimConfig {
  const sim = toSimConfig(normalizeOptions({ seed, humanCount }))
  delete sim.wolves
  delete sim.animals.rest
  sim.communities = { ...COMMUNITIES_CONFIG, joinAffinity: 2, joinFamiliarity: 5, comfortBase: 1, comfortPerSociability: 2, leaveBelow: 1, reviewEveryTicks: 200, forgetMemberTicks: 600 }
  return sim
}

function run(world: WorldState, ticks: number): SimEvent[] {
  const events: SimEvent[] = []
  for (let n = 0; n < ticks; n++) events.push(...tick(world).events)
  return events
}

const ofType = <T extends SimEvent['type']>(events: SimEvent[], type: T) =>
  events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type)

describe('communities runs (T-061 step 6)', () => {
  it('names every group once, and no human completes two conversations as initiator in a tick', () => {
    const changes: string[] = []
    for (const seed of [1, 2]) {
      const world = createWorld({ seed, sim: eagerSim(seed) })
      const events = run(world, 3000)
      const started = [...ofType(events, 'human.founded_group'), ...ofType(events, 'human.split_group')]
      const ids = started.map((e) => e.data.groupId)
      expect(new Set(ids).size).toBe(ids.length)
      expect(started.every((e) => e.data.groupId === `${e.actors[0]}:${e.tick}`)).toBe(true)
      const talks = ofType(events, 'human.conversed').filter((e) => e.data.completed)
      expect(new Set(talks.map((e) => `${e.actors[0]}:${e.tick}`)).size).toBe(talks.length)
      changes.push(...events.map((e) => e.type).filter((type) => type.endsWith('_group')))
    }
    // The run is worth something only if groups formed, grew and lost members in it.
    expect(new Set(changes)).toEqual(new Set(['human.founded_group', 'human.joined_group', 'human.left_group']))
  }, 120_000)

  it('keeps ids unique with conversations of one tick, splits included', () => {
    const sim = eagerSim(4, 20)
    // Every group is too big for everyone, so a pair that talks again splits.
    Object.assign(sim.communities!, { comfortBase: 0, comfortPerSociability: 0 })
    Object.assign(sim.social, { conversationTicksMin: 1, conversationTicksMax: 1, retryAfterTicks: 1 })
    const events = run(createWorld({ seed: 4, sim }), 1500)
    const splits = ofType(events, 'human.split_group')
    expect(splits.length).toBeGreaterThan(0)
    const ids = [...ofType(events, 'human.founded_group'), ...splits].map((e) => e.data.groupId)
    expect(new Set(ids).size).toBe(ids.length)
  }, 120_000)

  it('gives the same world for the same seed, also across a save', () => {
    const whole = createWorld({ seed: 7, sim: eagerSim(7) })
    const events = run(whole, 3000)
    const half = createWorld({ seed: 7, sim: eagerSim(7) })
    const first = run(half, 1500)
    expect(listHumans(half).some((human) => human.memory.group !== undefined)).toBe(true)
    const loaded = restoreWorld(JSON.parse(JSON.stringify(saveFile(half))))!
    expect([...first, ...run(loaded, 1500)]).toEqual(events)
    expect(loaded).toEqual(whole)
  }, 120_000)

  it('replays a live run with Creator commands', () => {
    const live = liveRun(3, eagerSim(3), { ticks: 2000, every: 50 })
    expect(replay(3, eagerSim(3), live.creator, 2000)).toEqual(live)
    expect(listHumans(live).some((human) => human.memory.group !== undefined)).toBe(true)
  }, 120_000)

  it('only adds beliefs with settling and relaying off: apart from them the world runs as with communities off', () => {
    const quiet = eagerSim(2)
    Object.assign(quiet.communities!, { settle: false, relayFactor: 0 })
    const on = createWorld({ seed: 2, sim: quiet })
    const offSim = eagerSim(2)
    delete offSim.communities
    const off = createWorld({ seed: 2, sim: offSim })
    const events = run(on, 2000)
    const plain = run(off, 2000)
    expect(events.filter((e) => !e.type.endsWith('_group'))).toEqual(plain)
    expect(plain.some((e) => e.type.endsWith('_group'))).toBe(false)
    expect(listHumans(off).some((human) => 'group' in human.memory)).toBe(false)
    for (const human of listHumans(on)) delete human.memory.group
    delete on.config.communities
    expect(on).toEqual(off)
  }, 120_000)
})
