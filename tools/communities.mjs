// Communities acceptance runs (tests/balance/communities.balance.ts), one process per world.
//   BALANCE_DIR=<folder> node tools/communities.mjs
// BALANCE_ARMS lists what to run as preset:arm (default: the five of V3_COMMUNITIES.md section 12),
// BALANCE_SHARDS sets the process count, BALANCE_SEEDS is first-last (default 1-20). The other
// BALANCE_* variables are passed on. Parts already in BALANCE_DIR are kept, so it can be resumed.
// With the default arms it then prints the report of each preset.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'

const vitest = join(dirname(createRequire(import.meta.url).resolve('vitest/package.json')), 'vitest.mjs')
const DEFAULT_ARMS = 'normal:off,normal:on,normal:settle,hard:off,hard:on'

/**
 * Runs the harness once.
 * @param env - Variables added to the environment.
 * @returns A promise of the exit code and the output.
 */
function run(env) {
  return new Promise((resolve, reject) => {
    const args = [vitest, 'run', '--config', 'vitest.balance.config.ts', 'tests/balance/communities.balance.ts', '--reporter=default', '--silent=false']
    const child = spawn(process.execPath, args, { env: { ...process.env, ...env } })
    let output = ''
    child.stdout.on('data', (data) => (output += data))
    child.stderr.on('data', (data) => (output += data))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, output }))
  })
}

/**
 * Takes jobs from the shared queue until it is empty; a failed job is noted and the rest go on.
 * @param queue - The jobs still waiting.
 * @param failures - Where the output of failed jobs goes.
 * @returns A promise that resolves when the queue is empty.
 */
async function work(queue, failures) {
  for (let job = queue.shift(); job; job = queue.shift()) {
    const start = performance.now()
    const { code, output } = await run(job) // NOSONAR S9382: one process runs one job after the other
    const name = `${job.BALANCE_PRESET}:${job.BALANCE_ARM} seed ${job.BALANCE_SEEDS}`
    console.log(`${code === 0 ? 'done' : 'FAILED'} ${name} ${((performance.now() - start) / 1000).toFixed(0)} s, ${queue.length} waiting`)
    if (code !== 0) failures.push(`${name}\n${output}`)
  }
}

const arms = (process.env.BALANCE_ARMS || DEFAULT_ARMS).split(',').map((text) => text.split(':'))
const [first, last = first] = (process.env.BALANCE_SEEDS || '1-20').split('-').map(Number)
const seeds = Array.from({ length: last - first + 1 }, (_, i) => String(first + i))
const queue = seeds.flatMap((seed) =>
  arms.map(([preset, arm]) => ({ BALANCE_COMMUNITIES: 'run', BALANCE_PRESET: preset, BALANCE_ARM: arm, BALANCE_SEEDS: seed })),
)
const shards = Math.max(1, Number(process.env.BALANCE_SHARDS) || availableParallelism() - 2)
const start = performance.now()
const failures = []
await Promise.all(Array.from({ length: shards }, () => work(queue, failures)))
console.log(`wall clock ${((performance.now() - start) / 60_000).toFixed(1)} min on ${shards} processes`)
if (failures.length > 0) {
  console.log(failures.join('\n'))
  process.exitCode = 1
} else if (!process.env.BALANCE_ARMS) {
  const reports = await Promise.all(
    ['normal', 'hard'].map((preset) => run({ BALANCE_COMMUNITIES: 'report', BALANCE_PRESET: preset, BALANCE_OUT: '' })),
  )
  for (const report of reports) console.log(report.output)
  if (reports.some((report) => report.code !== 0)) process.exitCode = 1
}
