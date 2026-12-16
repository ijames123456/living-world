import { describe, expect, it } from 'vitest'
import { decodeTiles, encodeTiles, packWorld } from '../../src/app/tileCodec'
import { restoreWorld, SAVE_SCHEMA } from '../../src/app/saveGame'
import { createWorld } from '../../src/simulation/engine/createWorld'
import { tick } from '../../src/simulation/engine/tick'
import type { Tile } from '../../src/simulation/engine/types'

const worldAfter = (ticks: number) => {
  const world = createWorld({ seed: 1 })
  for (let i = 0; i < ticks; i++) tick(world)
  return world
}

describe('tile codec', () => {
  it('round-trips every tile kind and unseen tiles', () => {
    const tiles: (Tile | null)[] = [null, null, 'grass', 'tree', 'rock', 'water', 'water', 'structure', 'bush', null]
    expect(encodeTiles(tiles)).toBe('2.gtr2wsb.')
    expect(decodeTiles('2.gtr2wsb.', tiles.length)).toEqual(tiles)
  })

  it.each(['3g', '5g', '4x', '4', '0g4g', '2g 2g', '999999999g'])('rejects %s for four tiles', (text) => {
    expect(() => decodeTiles(text, 4)).toThrow()
  })

  it('packs a world without touching it, and a JSON round trip restores it exactly', () => {
    const world = worldAfter(300)
    const before = JSON.stringify(world)
    const text = JSON.stringify({ schema: SAVE_SCHEMA, world: packWorld(world) })
    expect(JSON.stringify(world)).toBe(before)
    expect(text.length).toBeLessThan(before.length / 2)
    expect(JSON.stringify(restoreWorld(JSON.parse(text)))).toBe(before)
  })

  it('still loads a schema 15 save with tile arrays, and drops broken tile text', () => {
    const world = worldAfter(10)
    expect(restoreWorld({ schema: 15, world: structuredClone(world) })).not.toBeNull()
    const packed = JSON.parse(JSON.stringify(packWorld(world))) as { humans: Record<string, { memory: { tiles: string } }> }
    Object.values(packed.humans)[0]!.memory.tiles = '1g'
    expect(restoreWorld({ schema: SAVE_SCHEMA, world: packed })).toBeNull()
  })
})
