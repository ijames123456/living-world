import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { buildSnapshot, type AppPart } from '../../src/app/storeSnapshot'
import { summarizeGroups } from '../../src/simulation/communityView'
import { COMMUNITIES_CONFIG } from '../../src/simulation/engine/config'
import { createWorld } from '../../src/simulation/engine/createWorld'
import type { Human, WorldState } from '../../src/simulation/engine/types'
import { listHumans } from '../../src/simulation/selectors'
import { GroupBeliefSection } from '../../src/ui/GroupBeliefSection'
import { GroupsGroup } from '../../src/ui/GroupsGroup'
import { Knowledge } from '../../src/ui/KnowledgeTab'

// V3_COMMUNITIES.md section 8.

function scene(on = true): { world: WorldState; a: Human; b: Human; c: Human } {
  const sim = toSimConfig(normalizeOptions({ seed: 5 }))
  if (on) sim.communities = structuredClone(COMMUNITIES_CONFIG)
  const world = createWorld({ seed: 5, sim })
  const [a, b, c] = listHumans(world) as [Human, Human, Human]
  return { world, a, b, c }
}

function belongs(human: Human, id: string, members: string[]): void {
  human.memory.group = {
    id,
    sinceTick: 1500,
    home: { x: 3, y: 4 },
    members: Object.fromEntries(members.map((m) => [m, { tick: 1500 }])),
  }
}

const app = { events: [], newcomer: {} } as unknown as AppPart

describe('group view', () => {
  it('groups the living by the id they hold and counts beliefs that no longer hold', () => {
    const { world, a, b, c } = scene()
    const id = `${a.id}:1500`
    belongs(a, id, [b.id, 'gone'])
    belongs(b, id, [a.id, c.id])
    const before = structuredClone(world)
    expect(summarizeGroups(world)).toEqual({
      groups: [{ id, founderId: a.id, foundedTick: 1500, home: { x: 3, y: 4 }, memberIds: [a.id, b.id], staleBeliefs: 2 }],
      ungrouped: listHumans(world).length - 2,
    })
    expect(world).toEqual(before)
  })

  it('gives the snapshot each human own belief', () => {
    const { world, a, b } = scene()
    belongs(a, `${b.id}:100`, [b.id])
    const snapshot = buildSnapshot(world, app)
    expect(snapshot.humans[0]!.group).toEqual({ founderId: b.id, foundedTick: 100, sinceTick: 1500, memberIds: [b.id] })
    expect(snapshot.humans[1]!.group).toBeNull()
    expect(snapshot.communities?.groups).toHaveLength(1)
  })

  it('adds nothing with communities off', () => {
    const snapshot = buildSnapshot(scene(false).world, app)
    expect('communities' in snapshot).toBe(false)
    expect('group' in snapshot.humans[0]!).toBe(false)
  })

  it('is read by no other simulation module', () => {
    const files = Object.entries(
      import.meta.glob<string>('../../src/simulation/**/*.ts', { query: '?raw', import: 'default', eager: true }),
    )
    const importers = files.filter(([, source]) => /['"`][./]*\/communityView(\.ts)?['"`]/.test(source)).map(([path]) => path)
    expect(files.length).toBeGreaterThan(20)
    expect(importers).toEqual([])
  })
})

describe('group view text', () => {
  const names = { h1: 'Ada', h2: 'Bo' }

  it('names a group by its founder and day, with its size and stale beliefs', () => {
    const communities = {
      groups: [{ id: 'h1:1500', founderId: 'h1', foundedTick: 1500, home: { x: 0, y: 0 }, memberIds: ['h1', 'h2'], staleBeliefs: 1 }],
      ungrouped: 3,
    }
    const html = renderToStaticMarkup(createElement(GroupsGroup, { communities, names, onFocusGroup: () => {} }))
    expect(html).toContain('กลุ่มที่ Ada ตั้ง · วันที่ 2')
    expect(html).toContain('2 คน')
    expect(html).toContain('ยังจำคนที่ตายหรือออกแล้ว 1 รายการ')
    expect(html).toContain('คนที่ยังไม่มีกลุ่ม')
  })

  it('shows whom a human believes to be in its group', () => {
    const group = { founderId: 'h1', foundedTick: 0, sinceTick: 1500, memberIds: ['h2'] }
    const html = renderToStaticMarkup(createElement(GroupBeliefSection, { group, names }))
    expect(html).toContain('คนที่คิดว่าอยู่ในกลุ่ม')
    expect(html).toContain('<li>Bo</li>')
    expect(renderToStaticMarkup(createElement(GroupBeliefSection, { group: null, names }))).toContain('ยังไม่มีกลุ่ม')
  })

  it('names who saw a second-hand fact', () => {
    const heard = [{ key: 'food:f', kind: 'food' as const, fromId: 'h1', fromName: 'Ada', sourceName: 'Bo', heardTick: 0, confidence: 0.5 }]
    const knowledge = { explored: 0, water: false, shelter: false, shelters: 0, food: 0 }
    expect(renderToStaticMarkup(createElement(Knowledge, { knowledge, heard }))).toContain('· Bo เห็นเอง')
  })
})
