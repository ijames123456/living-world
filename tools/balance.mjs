// Same measurement as `npm run balance`, with the seeds split across processes.
// BALANCE_SHARDS sets the process count; every other BALANCE_* variable works as usual.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { availableParallelism, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const SEEDS = 20
const vitest = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs')

/** Runs the balance test once with `env` added. Resolves with its exit code and output. */
function run(env) {
  return new Promise((resolve, reject) => {
    const args = [vitest, 'run', '--config', 'vitest.balance.config.ts']
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, output }))
  })
}

const asked = Number(process.env.BALANCE_SHARDS) || availableParallelism() - 2
const shards = Math.min(SEEDS, Math.max(1, asked))
const dir = mkdtempSync(join(tmpdir(), 'balance-'))
try {
  const files = Array.from({ length: shards }, (_, i) => join(dir, `${i}.json`))
  const parts = await Promise.all(
    files.map((file, i) => {
      const first = Math.floor((i * SEEDS) / shards)
      const last = Math.floor(((i + 1) * SEEDS) / shards) - 1
      return run({ BALANCE_SEEDS: `${first}-${last}`, BALANCE_OUT: file, BALANCE_FROM: '' })
    }),
  )
  const failed = parts.find((part) => part.code !== 0)
  // The merge run summarizes all seeds, writes BALANCE_OUT and applies the band checks.
  const result = failed ?? (await run({ BALANCE_SEEDS: '', BALANCE_FROM: files.join('\n') }))
  console.log(result.output)
  process.exitCode = result.code ?? 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
