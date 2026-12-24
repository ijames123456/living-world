import { describe, expect, it } from 'vitest'
import { PRESETS, type PresetId } from '../../src/app/newGameOptions'
import { hashText, measureRun, plainHash, type ArmId, type RunResult, type RunSpec } from './communities'
import { judgeArms, reported, rowsC10, type Arms, type Row } from './communitiesGate'

/**
 * Communities acceptance harness (V3_COMMUNITIES.md section 12, rows C2 to C8 and C10). Skipped
 * unless `BALANCE_COMMUNITIES` names a mode:
 *   run     measures `BALANCE_SEEDS` for one `BALANCE_ARM`, one JSON part per seed; a part that is
 *           there already is kept, so a stopped run can go on
 *   report  joins the parts and prints every row for `BALANCE_PRESET`
 *   c10     the same for C10, from parts with 50 and 30 founders in the `on` arm
 *   verify  runs the seeds again without the observer and compares the state hash with the parts
 * `node tools/communities.mjs` spreads `run` over processes and then reports.
 *
 * `BALANCE_DIR` (required) holds the parts. `BALANCE_PRESET` normal or hard; `BALANCE_ARM` off, on
 * or settle; `BALANCE_SEEDS` as first-last, default 1-20; `BALANCE_FOUNDERS` default 6;
 * `BALANCE_TICKS` default 43 200 (C10 asks for 28 800: set it for those parts and for `c10`);
 * `BALANCE_OUT` writes the report as JSON.
 * Seeds 200 to 279 belong to the gate: they need `BALANCE_GATE=1`.
 */
declare const process: { env: Record<string, string | undefined> }

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string
  writeFileSync(path: string, text: string): void
  renameSync(from: string, to: string): void
  existsSync(path: string): boolean
  mkdirSync(path: string, options: { recursive: boolean }): void
  readdirSync(path: string, options: { recursive: boolean }): string[]
}

const loadFs = async () => (await import(/* @vite-ignore */ 'node:fs' as string)) as Fs

/** What one run writes. `code` ties it to the simulation that made it. */
interface Part {
  code: string
  seconds: number
  result: RunResult
}

const ARMS: readonly ArmId[] = ['off', 'on', 'settle']
const env = process.env
const mode = env.BALANCE_COMMUNITIES

function oneOf<T extends string>(key: string, value: string, allowed: readonly T[]): T {
  if (!allowed.includes(value as T)) throw new Error(`${key} must be one of ${allowed.join(', ')}: ${value}`)
  return value as T
}

function wholeNumber(key: string, fallback: number): number {
  const value = env[key] ? Number(env[key]) : fallback
  if (!Number.isInteger(value) || value < 1) throw new Error(`${key} must be a whole number from 1: ${env[key]}`)
  return value
}

function seedsAsked(): number[] {
  const text = env.BALANCE_SEEDS || '1-20'
  const [first, last = first] = text.split('-').map(Number)
  if (!Number.isInteger(first) || !Number.isInteger(last) || first! < 1 || first! > last!) throw new Error(`BALANCE_SEEDS must be first-last: ${text}`)
  if (last! >= 200 && first! <= 279 && env.BALANCE_GATE !== '1') throw new Error('seeds 200 to 279 are reserved for the gate (BALANCE_GATE=1)')
  return Array.from({ length: last! - first! + 1 }, (_, i) => first! + i)
}

function directory(): string {
  if (!env.BALANCE_DIR) throw new Error('BALANCE_DIR is required')
  return env.BALANCE_DIR
}

const preset = () => oneOf('BALANCE_PRESET', env.BALANCE_PRESET || 'normal', Object.keys(PRESETS) as PresetId[])

function specsFor(arm: ArmId, founders = wholeNumber('BALANCE_FOUNDERS', 6)): RunSpec[] {
  const ticks = wholeNumber('BALANCE_TICKS', 43_200)
  return seedsAsked().map((seed) => ({ seed, preset: preset(), arm, founders, ticks }))
}

const pathOf = (s: RunSpec) => `${directory()}/${s.preset}-${s.arm}-f${s.founders}-t${s.ticks}-s${s.seed}.json`

/** Hash of the code that decides a run, so parts of different versions never mix. */
function codeHash(fs: Fs): string {
  const files = ['src/simulation', 'src/shared'].flatMap((dir) => fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`))
  const all = [...files, 'src/app/newGameOptions.ts', 'tests/balance/communities.ts'].sort()
  return hashText(all.map((file) => fs.readFileSync(file, 'utf8')).join('\n'))
}

function readPart(fs: Fs, spec: RunSpec, code: string): Part {
  const part = JSON.parse(fs.readFileSync(pathOf(spec), 'utf8')) as Part
  if (part.code !== code) throw new Error(`${pathOf(spec)} was made by other code: use a new BALANCE_DIR`)
  return part
}

function readRuns(fs: Fs, specs: RunSpec[]): RunResult[] {
  const missing = specs.filter((spec) => !fs.existsSync(pathOf(spec)))
  if (missing.length > 0) throw new Error(`missing parts: ${missing.map(pathOf).join(', ')}`)
  const code = codeHash(fs)
  return specs.map((spec) => readPart(fs, spec, code).result)
}

function measurePart(fs: Fs, spec: RunSpec, code: string): void {
  if (fs.existsSync(pathOf(spec))) {
    readPart(fs, spec, code)
    return
  }
  const start = performance.now()
  const result = measureRun(spec)
  const part: Part = { code, seconds: (performance.now() - start) / 1000, result }
  // Written beside and renamed, so a stopped run leaves no half part.
  fs.writeFileSync(`${pathOf(spec)}.tmp`, JSON.stringify(part))
  fs.renameSync(`${pathOf(spec)}.tmp`, pathOf(spec))
}

function print(title: string, rows: Row[], extra: Record<string, unknown>): void {
  const lines = rows.map((r) => `${r.id.padEnd(5)}${r.verdict.toUpperCase().padEnd(8)} ${r.metric}: ${r.value}  [${r.threshold}]  (${r.counts})`)
  console.log([title, ...lines, ...Object.entries(extra).map(([key, value]) => `${key}: ${JSON.stringify(value)}`)].join('\n'))
}

function finish(fs: Fs, title: string, rows: Row[], extra: Record<string, unknown>): void {
  print(title, rows, extra)
  if (env.BALANCE_OUT) fs.writeFileSync(env.BALANCE_OUT, JSON.stringify({ title, rows, extra }, null, 2))
}

function loadArms(fs: Fs): Arms {
  const arms: Arms = { off: readRuns(fs, specsFor('off')), on: readRuns(fs, specsFor('on')) }
  // Section 12 has the third arm on `normal` only.
  if (preset() === 'normal') arms.settle = readRuns(fs, specsFor('settle'))
  return arms
}

describe.runIf(mode === 'run')('communities: run', () => {
  it('measures the seeds of one arm', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const specs = specsFor(oneOf('BALANCE_ARM', env.BALANCE_ARM ?? '', ARMS))
    fs.mkdirSync(directory(), { recursive: true })
    const code = codeHash(fs)
    for (const spec of specs) measurePart(fs, spec, code)
    expect(specs.every((spec) => fs.existsSync(pathOf(spec)))).toBe(true)
  })
})

describe.runIf(mode === 'report')('communities: report', () => {
  it('judges C2 to C8', async () => {
    const fs = await loadFs()
    const arms = loadArms(fs)
    const extra = Object.fromEntries(Object.entries(arms).map(([arm, runs]) => [arm, reported(runs as RunResult[])]))
    finish(fs, `preset ${preset()}, ${arms.on.length} seeds`, judgeArms(arms, preset() === 'hard' ? 'hard' : 'normal'), extra)
  })
})

describe.runIf(mode === 'c10')('communities: C10', () => {
  it('judges 50 founders against 30', async () => {
    const fs = await loadFs()
    const [fifty, thirty] = [readRuns(fs, specsFor('on', 50)), readRuns(fs, specsFor('on', 30))]
    finish(fs, `C10, preset ${preset()}`, rowsC10(fifty, thirty), { fifty: reported(fifty), thirty: reported(thirty) })
  })
})

describe.runIf(mode === 'verify')('communities: verify', () => {
  it('gives the same world without the observer', { timeout: 24 * 3_600_000 }, async () => {
    const fs = await loadFs()
    const specs = specsFor(oneOf('BALANCE_ARM', env.BALANCE_ARM ?? '', ARMS))
    const measured = readRuns(fs, specs).map((run) => run.hash)
    expect(specs.map(plainHash)).toEqual(measured)
  })
})
