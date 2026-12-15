import { describe, expect, it } from 'vitest'
import { appendWorldLog, handleWorldLogRequest, isWorldId, pruneWorldLogs, STALE_AFTER_MS, type FsLike } from '../../tools/worldLog'

const ID = '123e4567-e89b-12d3-a456-426614174000'
const OTHER = '223e4567-e89b-12d3-a456-426614174000'

function fakeFs() {
  const files = new Map<string, { text: string; mtimeMs: number }>()
  const fs: FsLike = {
    mkdir: async () => undefined,
    appendFile: async (path, text) => {
      files.set(path, { text: (files.get(path)?.text ?? '') + text, mtimeMs: 0 })
    },
    stat: async (path) => {
      const f = files.get(path)
      return f ? { size: f.text.length, mtimeMs: f.mtimeMs } : null
    },
    readdir: async () => [...files.keys()].map((p) => p.split('/').pop()!),
    unlink: async (path) => {
      files.delete(path)
    },
  }
  return { fs, files }
}

describe('worldLog', () => {
  it('accepts only UUID ids', () => {
    expect(isWorldId(ID)).toBe(true)
    for (const bad of ['', '../x', `${ID}/..`, 'abc', ID.toUpperCase()]) expect(isWorldId(bad)).toBe(false)
  })

  it('appends lines, ending each with a newline', async () => {
    const { fs, files } = fakeFs()
    await appendWorldLog(fs, ID, '{"a":1}')
    await appendWorldLog(fs, ID, '{"b":2}\n')
    expect(files.get(`.logs/worlds/${ID}.jsonl`)!.text).toBe('{"a":1}\n{"b":2}\n')
  })

  it('writes the batch that crosses the limit, then a marker, then refuses', async () => {
    const { fs, files } = fakeFs()
    expect(await appendWorldLog(fs, ID, 'x'.repeat(60), 100)).toBe(true)
    expect(await appendWorldLog(fs, ID, 'y'.repeat(60), 100)).toBe(true)
    const text = files.get(`.logs/worlds/${ID}.jsonl`)!.text
    expect(text).toContain('y'.repeat(60))
    expect(text.trimEnd().split('\n').at(-1)).toContain('log.truncated')
    const size = text.length
    expect(await appendWorldLog(fs, ID, 'z', 100)).toBe(false)
    expect(files.get(`.logs/worlds/${ID}.jsonl`)!.text.length).toBe(size)
  })

  it('deletes only logs older than the limit', async () => {
    const { fs, files } = fakeFs()
    await appendWorldLog(fs, ID, 'old')
    await appendWorldLog(fs, OTHER, 'fresh')
    files.get(`.logs/worlds/${OTHER}.jsonl`)!.mtimeMs = STALE_AFTER_MS + 500
    files.set('.logs/worlds/notes.txt', { text: 'keep', mtimeMs: 0 })
    const removed = await pruneWorldLogs(fs, STALE_AFTER_MS + 1000)
    expect(removed).toEqual([`${ID}.jsonl`])
    expect(files.has(`.logs/worlds/${ID}.jsonl`)).toBe(false)
    expect(files.has(`.logs/worlds/${OTHER}.jsonl`)).toBe(true)
    expect(files.has('.logs/worlds/notes.txt')).toBe(true)
  })

  it('survives a missing log folder', async () => {
    const { fs } = fakeFs()
    fs.readdir = async () => {
      throw new Error('ENOENT')
    }
    expect(await pruneWorldLogs(fs, 1)).toEqual([])
  })

  describe('handleWorldLogRequest', () => {
    const post = { method: 'POST', id: ID, host: 'localhost:5173', body: '{"a":1}', bodyTooLarge: false }

    it('writes a post from the same origin or with no origin', async () => {
      const { fs, files } = fakeFs()
      expect(await handleWorldLogRequest(fs, post)).toBe(204)
      expect(await handleWorldLogRequest(fs, { ...post, origin: 'http://localhost:5173' })).toBe(204)
      expect(files.get(`.logs/worlds/${ID}.jsonl`)!.text).toBe('{"a":1}\n{"a":1}\n')
    })

    it('refuses a wrong method, a bad id, another origin and a large body, and writes nothing', async () => {
      const { fs, files } = fakeFs()
      expect(await handleWorldLogRequest(fs, { ...post, method: 'GET' })).toBe(400)
      expect(await handleWorldLogRequest(fs, { ...post, id: '../x' })).toBe(400)
      expect(await handleWorldLogRequest(fs, { ...post, origin: 'https://evil.example' })).toBe(403)
      expect(await handleWorldLogRequest(fs, { ...post, origin: 'not a url' })).toBe(403)
      expect(await handleWorldLogRequest(fs, { ...post, bodyTooLarge: true })).toBe(413)
      expect(files.size).toBe(0)
    })
  })
})
