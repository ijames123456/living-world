/** Shared setup of the SimulationStore characterization tests. */
import { normalizeOptions, toSimConfig } from '../../src/app/newGameOptions'
import { SimulationStore } from '../../src/app/store'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { compareStrings } from '../../src/shared/utils/compare'
import type { TilePos } from '../../src/shared/utils/grid'

/** FNV-1a over JSON with sorted object keys, so only values count and not key order. */
function hash(value: unknown): string {
  const text = JSON.stringify(value, (_key, v: unknown) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v
    return Object.fromEntries(Object.entries(v).sort(([a], [b]) => compareStrings(a, b)))
  })
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16)
}

/** A store on a new-game world (population and wolves) plus a starting shelter, with a counting clock and a step recorder. */
export function harness(capacity = 50) {
  const sim = toSimConfig(normalizeOptions({ seed: 7, humanCount: 4 }))
  sim.startingShelter = true
  let reads = 0
  const store = new SimulationStore(createWorld({ seed: 7, sim }), capacity, () => ++reads)
  let published = 0
  store.subscribe(() => published++)
  const trace: string[] = []
  const step = (name: string, action: () => unknown = () => undefined) => {
    const before = { published, reads, snapshot: store.getSnapshot() }
    const result = action()
    const returned = result === undefined ? '-' : JSON.stringify(result)
    const snapshot = store.getSnapshot()
    trace.push(
      `${name} | p${published - before.published} r${reads - before.reads} ` +
        `${snapshot === before.snapshot ? 'same' : 'new'} ${returned} ${hash(snapshot)}`,
    )
  }
  // Lets the publish interval pass without the store reading the clock.
  const skip = (ms: number) => (reads += ms)
  return { store, step, trace, skip, readsSoFar: () => reads }
}

/** The first tile, row by row, that matches. */
export function findTile(store: SimulationStore, match: (pos: TilePos) => boolean): TilePos {
  const { width, height } = store.world.map
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (match({ x, y })) return { x, y }
    }
  }
  throw new Error('no such tile')
}

export const freeFoodTile = (store: SimulationStore) =>
  findTile(store, (pos) => store.check({ type: 'place_food', pos, amount: 1 }) === null)

export const firstBush = (store: SimulationStore) => Object.values(store.world.resources).find((r) => r.kind === 'food')!

export const ids = (store: SimulationStore) => Object.keys(store.world.humans)
