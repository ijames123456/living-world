/**
 * Dev-only world logs (T-033, D-058). The browser posts event lines for each world; this
 * code appends them to `.logs/worlds/<worldId>.jsonl` and deletes files nobody updates.
 * It takes the file system as an argument, so tests pass a fake and it needs no Node types.
 */

export const WORLD_LOG_DIR = '.logs/worlds'
export const WORLD_LOG_ROUTE = '/__worldlog/'
/** A world's log stops growing here; a `log.truncated` line says so. */
export const MAX_LOG_BYTES = 20 * 1024 * 1024
/** A log not updated for this long belongs to a world nobody plays. */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000
export const PRUNE_EVERY_MS = 60 * 60 * 1000
/** One post is a batch of about 60 KB of text; anything far above that is not ours. */
export const MAX_BODY_BYTES = 256 * 1024

export interface FsLike {
  mkdir(dir: string): Promise<void>
  appendFile(path: string, text: string): Promise<void>
  /** Null when the file does not exist. */
  stat(path: string): Promise<{ size: number; mtimeMs: number } | null>
  readdir(dir: string): Promise<string[]>
  unlink(path: string): Promise<void>
}

/** A UUID only, so an id can never reach outside the log folder. */
export function isWorldId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
}

const logPath = (id: string) => `${WORLD_LOG_DIR}/${id}.jsonl`

/**
 * Appends lines to a world's log. Returns false once the limit has stopped it. The batch that
 * crosses the limit is still written, then a `log.truncated` line, so the file ends by a little
 * more than `maxBytes` at most.
 */
export async function appendWorldLog(fs: FsLike, id: string, text: string, maxBytes = MAX_LOG_BYTES): Promise<boolean> {
  const path = logPath(id)
  await fs.mkdir(WORLD_LOG_DIR)
  const size = (await fs.stat(path))?.size ?? 0
  if (size >= maxBytes) return false
  const body = text.endsWith('\n') ? text : `${text}\n`
  await fs.appendFile(path, body)
  if (size + body.length >= maxBytes) {
    await fs.appendFile(path, `${JSON.stringify({ type: 'log.truncated', maxBytes })}\n`)
  }
  return true
}

/** Deletes logs not updated for `staleAfterMs`. Returns the file names removed. */
export async function pruneWorldLogs(fs: FsLike, now: number, staleAfterMs = STALE_AFTER_MS): Promise<string[]> {
  let names: string[]
  try {
    names = await fs.readdir(WORLD_LOG_DIR)
  } catch {
    return []
  }
  const logs = names.filter((name) => name.endsWith('.jsonl') && isWorldId(name.slice(0, -'.jsonl'.length)))
  const removed = await Promise.all(
    logs.map(async (name) => {
      const info = await fs.stat(`${WORLD_LOG_DIR}/${name}`)
      if (!info || now - info.mtimeMs <= staleAfterMs) return null
      await fs.unlink(`${WORLD_LOG_DIR}/${name}`)
      return name
    }),
  )
  return removed.filter((name) => name !== null)
}

export interface LogRequest {
  method?: string
  /** The path after the route, for example `<uuid>`. */
  id: string
  origin?: string
  host?: string
  body: string
  bodyTooLarge: boolean
}

/**
 * Decides one post and writes it. Returns the HTTP status: 204 written (or the world's log
 * is full), 400 wrong method or id, 403 another site's page (a different `Origin`), 413 too big.
 * Without an `Origin` header (curl, a same-origin GET) the post is let through.
 */
export async function handleWorldLogRequest(fs: FsLike, request: LogRequest): Promise<number> {
  if (request.method !== 'POST' || !isWorldId(request.id)) return 400
  if (request.origin !== undefined) {
    let originHost: string | null = null
    try {
      originHost = new URL(request.origin).host
    } catch {
      // A malformed Origin is refused below.
    }
    if (originHost === null || originHost !== request.host) return 403
  }
  if (request.bodyTooLarge) return 413
  await appendWorldLog(fs, request.id, request.body)
  return 204
}
