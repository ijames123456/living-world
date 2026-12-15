import { appendFile, mkdir, readdir, stat, unlink } from 'node:fs/promises'
import type { Plugin } from 'vite'
import { appendWorldLog, isWorldId, pruneWorldLogs, PRUNE_EVERY_MS, WORLD_LOG_ROUTE, type FsLike } from './worldLog'

const fs: FsLike = {
  mkdir: async (dir) => void (await mkdir(dir, { recursive: true })),
  appendFile,
  stat: async (path) => {
    try {
      return await stat(path)
    } catch {
      return null
    }
  },
  readdir,
  unlink,
}

interface Req {
  method?: string
  url?: string
  on(event: 'data', cb: (chunk: Uint8Array) => void): void
  on(event: 'end', cb: () => void): void
}
interface Res {
  statusCode: number
  end(): void
}

/** Dev server only: `POST /__worldlog/<id>` appends the body to that world's log file. */
export function worldLogPlugin(): Plugin {
  return {
    name: 'world-log',
    apply: 'serve',
    configureServer(server) {
      // Vitest also runs this hook, without an HTTP server; a timer there would keep it from exiting.
      if (!server.httpServer) return
      const prune = () => void pruneWorldLogs(fs, Date.now()).catch(() => undefined)
      prune()
      const timer = setInterval(prune, PRUNE_EVERY_MS)
      server.httpServer.on('close', () => clearInterval(timer))
      server.middlewares.use(WORLD_LOG_ROUTE, (rawReq, rawRes) => {
        const req = rawReq as unknown as Req
        const res = rawRes as unknown as Res
        const id = (req.url ?? '').replace(/^\//, '')
        if (req.method !== 'POST' || !isWorldId(id)) {
          res.statusCode = 400
          res.end()
          return
        }
        const chunks: Uint8Array[] = []
        req.on('data', (chunk) => chunks.push(chunk))
        req.on('end', () => {
          const text = new TextDecoder().decode(Uint8Array.from(chunks.flatMap((c) => [...c])))
          appendWorldLog(fs, id, text).then(
            () => {
              res.statusCode = 204
              res.end()
            },
            () => {
              res.statusCode = 500
              res.end()
            },
          )
        })
      })
    },
  }
}
