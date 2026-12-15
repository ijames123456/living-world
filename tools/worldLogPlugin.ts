import { appendFile, mkdir, readdir, stat, unlink } from 'node:fs/promises'
import type { Plugin } from 'vite'
import {
  handleWorldLogRequest,
  MAX_BODY_BYTES,
  pruneWorldLogs,
  PRUNE_EVERY_MS,
  WORLD_LOG_ROUTE,
  type FsLike,
} from './worldLog.ts'

const fs: FsLike = {
  mkdir: async (dir) => {
    await mkdir(dir, { recursive: true })
  },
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
  headers: Record<string, string | string[] | undefined>
  on(event: 'data', cb: (chunk: Uint8Array) => void): void
  on(event: 'end', cb: () => void): void
}
interface Res {
  statusCode: number
  end(): void
}

const header = (req: Req, name: string): string | undefined => {
  const value = req.headers[name]
  return Array.isArray(value) ? value[0] : value
}

/** Dev server only: `POST /__worldlog/<id>` appends the body to that world's log file. */
export function worldLogPlugin(): Plugin {
  return {
    name: 'world-log',
    apply: 'serve',
    configureServer(server) {
      // Vitest also runs this hook, without an HTTP server; a timer there would keep it from exiting.
      if (!server.httpServer) return
      const prune = () => {
        pruneWorldLogs(fs, Date.now()).catch(() => undefined)
      }
      prune()
      const timer = setInterval(prune, PRUNE_EVERY_MS)
      server.httpServer.on('close', () => clearInterval(timer))
      server.middlewares.use(WORLD_LOG_ROUTE, (rawReq, rawRes) => {
        const req = rawReq as unknown as Req
        const res = rawRes as unknown as Res
        const chunks: Uint8Array[] = []
        let size = 0
        req.on('data', (chunk) => {
          size += chunk.length
          if (size <= MAX_BODY_BYTES) chunks.push(chunk)
        })
        req.on('end', () => {
          const bytes = new Uint8Array(Math.min(size, MAX_BODY_BYTES))
          let offset = 0
          for (const chunk of chunks) {
            bytes.set(chunk, offset)
            offset += chunk.length
          }
          handleWorldLogRequest(fs, {
            method: req.method,
            id: (req.url ?? '').replace(/^\//, ''),
            origin: header(req, 'origin'),
            host: header(req, 'host'),
            body: new TextDecoder().decode(bytes),
            bodyTooLarge: size > MAX_BODY_BYTES,
          }).then(
            (status) => {
              res.statusCode = status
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
