import type { SimEvent, WorldState } from '../simulation/engine/types'
import { getHeard, getKnowledge } from '../simulation/selectors'
import type { SaveStore } from './saveGame'

/** Dev-only world log (T-033, D-058). The server side is `tools/worldLog.ts`. */

const TICKS_PER_DAY = 1440
/** Browsers cap a keepalive body near 64 KiB, so a batch stays below it. */
const MAX_BATCH_CHARS = 60_000

export const WORLD_ID_RECORD = 'worldId'

export type LogSender = (worldId: string, text: string) => void

/**
 * `crypto.randomUUID` exists only in secure contexts (https, localhost); `getRandomValues` works everywhere.
 *
 * @returns A random UUID string.
 */
export function newWorldId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const loading = new WeakMap<SaveStore, Promise<string>>()

/**
 * Reads the saved world id, or makes and saves a new one. Any storage failure gives a fresh unsaved id.
 *
 * @param store - The storage that holds the world id record.
 * @returns The world id.
 */
async function readOrCreateWorldId(store: SaveStore): Promise<string> {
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

/**
 * The id saved beside the world, or a new one when there is none. Calls that overlap (React's
 * StrictMode runs the boot effect twice) share one lookup, so they cannot make two ids.
 *
 * @param store - The storage that holds the world id record.
 * @returns A promise of the world id.
 */
export function loadOrCreateWorldId(store: SaveStore): Promise<string> {
  let pending = loading.get(store)
  if (!pending) {
    pending = readOrCreateWorldId(store)
    loading.set(store, pending)
    void pending.finally(() => loading.delete(store))
  }
  return pending
}

/**
 * Never throws: a failed post only loses log lines.
 *
 * @param worldId - The world the lines belong to.
 * @param text - The JSON lines to post.
 */
export const postToDevServer: LogSender = (worldId, text) => {
  void fetch(`/__worldlog/${worldId}`, { method: 'POST', body: text, keepalive: text.length < MAX_BATCH_CHARS }).catch(
    () => undefined,
  )
}

/**
 * The daily summary line of a world: who is alive, who ever lived, what each human heard and explored.
 *
 * @param world - The world to summarize.
 * @returns A `world.daily` record ready to be written as JSON.
 */
function dailySummary(world: WorldState) {
  return {
    type: 'world.daily',
    day: Math.floor(world.tick / TICKS_PER_DAY) + 1,
    tick: world.tick,
    alive: Object.keys(world.humans).length,
    everLived: Object.keys(world.population?.records ?? {}).length,
    humans: Object.values(world.humans).map((human) => ({
      id: human.id,
      heard: getHeard(world, human).map(({ kind, fromId, heardTick, confidence }) => ({ kind, fromId, heardTick, confidence })),
      explored: Number(getKnowledge(human).explored.toFixed(3)),
    })),
  }
}

/**
 * Joins JSON lines into batches that stay under the body cap and sends each one.
 *
 * @param worldId - The id the batches are sent under.
 * @param lines - The JSON lines to send, in order.
 * @param send - Receives each batch.
 */
function sendInBatches(worldId: string, lines: readonly string[], send: LogSender): void {
  let batch = ''
  for (const text of lines) {
    if (batch.length > 0 && batch.length + text.length > MAX_BATCH_CHARS) {
      send(worldId, batch)
      batch = ''
    }
    batch += `${text}\n`
  }
  send(worldId, batch)
}

/**
 * Collects a world's events and a daily summary as JSON lines and hands them to `send` in
 * batches. The first line says how the world was made, so a reader can tell, for example,
 * whether knowledge transfer was on.
 *
 * @param worldId - The id of the world, written in the header and used as the batch key.
 * @param world - The world being logged; read for its tick, humans and config.
 * @param send - Receives each batch of lines.
 * @returns `record` to call with each run's events, and `flush` to send what is pending.
 */
export function createWorldLog(worldId: string, world: WorldState, send: LogSender) {
  let pending: string[] = []
  let lastDay = Math.floor(world.tick / TICKS_PER_DAY)
  /** Queues one value as a JSON line.
   * @param value - The object to write.
   * @returns The new number of pending lines. */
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

  /** Sends the pending lines in batches and empties the queue. */
  const flush = () => {
    if (pending.length === 0) return
    sendInBatches(worldId, pending, send)
    pending = []
  }

  return {
    /** Call after each run of ticks with the events it produced.
     * @param events - The events of the run. */
    record(events: readonly SimEvent[]) {
      for (const event of events) line(event)
      const day = Math.floor(world.tick / TICKS_PER_DAY)
      if (day > lastDay) {
        lastDay = day
        line(dailySummary(world))
      }
    },
    flush,
  }
}
