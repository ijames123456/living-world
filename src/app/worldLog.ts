import type { SimEvent, WorldState } from '../simulation/engine/types'
import { getHeard, getKnowledge } from '../simulation/selectors'
import type { SaveStore } from './saveGame'

/** Dev-only world log (T-033, D-058). The server side is `tools/worldLog.ts`. */

const TICKS_PER_DAY = 1440
/** Browsers cap a keepalive body near 64 KiB, so a batch stays below it. */
const MAX_BATCH_CHARS = 60_000

export const WORLD_ID_RECORD = 'worldId'

export type LogSender = (worldId: string, text: string) => void

export const newWorldId = (): string => crypto.randomUUID()

/** The id saved beside the world, or a new one when there is none. */
export async function loadOrCreateWorldId(store: SaveStore): Promise<string> {
  try {
    const saved = await store.get(WORLD_ID_RECORD)
    if (typeof saved === 'string') return saved
    const id = newWorldId()
    await store.put(WORLD_ID_RECORD, id)
    return id
  } catch {
    return newWorldId()
  }
}

/** Never throws: a failed post only loses log lines. */
export const postToDevServer: LogSender = (worldId, text) => {
  void fetch(`/__worldlog/${worldId}`, { method: 'POST', body: text, keepalive: text.length < MAX_BATCH_CHARS }).catch(
    () => undefined,
  )
}

/**
 * Collects a world's events and a daily summary as JSON lines and hands them to `send` in
 * batches. The first line says how the world was made, so a reader can tell, for example,
 * whether knowledge transfer was on.
 */
export function createWorldLog(worldId: string, world: WorldState, send: LogSender) {
  let pending: string[] = []
  let lastDay = Math.floor(world.tick / TICKS_PER_DAY)
  const line = (value: object) => pending.push(JSON.stringify(value))

  line({
    type: 'world.header',
    worldId,
    loggedAt: new Date().toISOString(),
    seed: world.seed,
    tick: world.tick,
    humans: Object.keys(world.humans).length,
    knowledge: world.config.social.knowledge,
  })

  const summary = () => ({
    type: 'world.daily',
    day: Math.floor(world.tick / TICKS_PER_DAY) + 1,
    tick: world.tick,
    humans: Object.values(world.humans).map((human) => ({
      id: human.id,
      heard: getHeard(world, human).map(({ kind, fromId, heardTick, confidence }) => ({ kind, fromId, heardTick, confidence })),
      explored: Number(getKnowledge(human).explored.toFixed(3)),
    })),
  })

  const flush = () => {
    if (pending.length === 0) return
    let batch = ''
    for (const text of pending) {
      if (batch.length > 0 && batch.length + text.length > MAX_BATCH_CHARS) {
        send(worldId, batch)
        batch = ''
      }
      batch += `${text}\n`
    }
    send(worldId, batch)
    pending = []
  }

  return {
    /** Call after each run of ticks with the events it produced. */
    record(events: readonly SimEvent[]) {
      for (const event of events) line(event)
      const day = Math.floor(world.tick / TICKS_PER_DAY)
      if (day > lastDay) {
        lastDay = day
        line(summary())
      }
    },
    flush,
  }
}
