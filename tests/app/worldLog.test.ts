import { describe, expect, it, vi } from 'vitest'
import { SimulationStore } from '../../src/app/store'
import { createWorldLog, loadOrCreateWorldId, newWorldId, WORLD_ID_RECORD } from '../../src/app/worldLog'
import type { SaveStore } from '../../src/app/saveGame'
import type { SimEvent } from '../../src/simulation/engine/types'
import { createWorld } from '../../src/simulation/engine/createWorld'

const ID = '123e4567-e89b-12d3-a456-426614174000'

function fakeStore(): SaveStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async (k) => data.get(k),
    put: async (k, v) => {
      data.set(k, v)
    },
    delete: async (k) => {
      data.delete(k)
    },
  }
}

describe('worldLog', () => {
  it('writes a header, every event and one daily summary per day', () => {
    const world = createWorld({ seed: 4 })
    const store = new SimulationStore(world, 5)
    const sent: string[] = []
    const log = createWorldLog(ID, world, (id, text) => sent.push(`${id}|${text}`))
    const seen: unknown[] = []
    store.addEventSink((events) => {
      seen.push(...events)
      log.record(events)
    })
    for (const n of [1440, 1440, 10]) store.runTicks(n)
    log.flush()

    const lines = sent.flatMap((s) => s.slice(ID.length + 1).trimEnd().split('\n')).map((l) => JSON.parse(l) as { type: string })
    expect(sent.every((s) => s.startsWith(`${ID}|`))).toBe(true)
    expect(lines[0]!.type).toBe('world.header')
    expect(lines.filter((l) => l.type === 'world.daily')).toHaveLength(2)
    expect(seen.length).toBeGreaterThan(5)
    expect(lines.length).toBe(1 + seen.length + 2)
  })

  it('splits a large flush into batches and sends nothing when empty', () => {
    const world = createWorld({ seed: 4 })
    const sent: string[] = []
    const log = createWorldLog(ID, world, (_id, text) => sent.push(text))
    const big = Array.from({ length: 2000 }, (): SimEvent => ({ tick: 1, actors: ['a'], type: 'human.ate', data: { hunger: 1 } }))
    log.record(big)
    log.flush()
    expect(sent.length).toBeGreaterThan(1)
    expect(sent.every((t) => t.length <= 60_100)).toBe(true)
    sent.length = 0
    log.flush()
    expect(sent).toHaveLength(0)
  })

  it('keeps a saved world id and makes one when missing', async () => {
    const store = fakeStore()
    const made = await loadOrCreateWorldId(store)
    expect(made).toMatch(/^[0-9a-f-]{36}$/)
    expect(store.data.get(WORLD_ID_RECORD)).toBe(made)
    expect(await loadOrCreateWorldId(store)).toBe(made)
  })

  it('makes a v4 UUID without crypto.randomUUID (insecure context)', () => {
    vi.stubGlobal('crypto', { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) })
    try {
      const ids = new Set(Array.from({ length: 50 }, newWorldId))
      expect(ids.size).toBe(50)
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('gives overlapping lookups the same id', async () => {
    const store = fakeStore()
    const [a, b] = await Promise.all([loadOrCreateWorldId(store), loadOrCreateWorldId(store)])
    expect(a).toBe(b)
    expect(store.data.get(WORLD_ID_RECORD)).toBe(a)
  })
})
