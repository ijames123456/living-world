import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint()

async function ruleIds(filePath: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return result?.messages.map((message) => message.ruleId) ?? []
}

const IMPORTS = '@typescript-eslint/no-restricted-imports'

describe('layer rules', () => {
  it.each([
    ['src/simulation/engine/x.ts', "import 'phaser'", IMPORTS],
    ['src/simulation/engine/x.ts', "import 'react'", IMPORTS],
    ['src/simulation/engine/x.ts', "import '../../rendering/scenes/WorldScene'", IMPORTS],
    ['src/shared/utils/x.ts', "import '../../simulation/engine/x'", IMPORTS],
    ['src/rendering/scenes/x.ts', "import '../../simulation/engine/tick'", IMPORTS],
    ['src/rendering/scenes/x.ts', "import '../../app/store'", IMPORTS],
    ['src/ui/x.ts', "import 'phaser'", IMPORTS],
    ['src/ui/x.ts', "import '../app/SimulationClock'", IMPORTS],
    ['src/ui/x.ts', "import '../app/storeTypes'", IMPORTS],
    ['src/simulation/ai/x.ts', 'export const x = Math.random()', 'no-restricted-properties'],
    ['src/simulation/ai/x.ts', 'export const x = Date.now()', 'no-restricted-globals'],
    ['src/simulation/memory/x.ts', 'declare const memory: any\nmemory.tiles[0] = null', 'no-restricted-syntax'],
    ['src/simulation/ai/x.ts', "declare const human: any\nhuman.memory.tiles[0] = 'grass'", 'no-restricted-syntax'],
    ['src/simulation/ai/x.ts', 'declare const memory: any\nmemory.tiles.fill(null)', 'no-restricted-syntax'],
  ])('rejects in %s: %s', async (filePath, code, rule) => {
    expect(await ruleIds(filePath, code)).toContain(rule)
  })

  it.each([
    ['src/simulation/engine/x.ts', "import '../../shared/utils/grid'"],
    ['src/rendering/scenes/x.ts', "import '../../simulation/selectors'"],
    [
      'src/rendering/scenes/x.ts',
      "import type { T } from '../../simulation/engine/types'\nexport type U = T",
    ],
    ['src/ui/x.ts', "import '../app/store'"],
    ['src/simulation/world/x.ts', "declare const map: { tiles: string[] }\nmap.tiles[0] = 'grass'"],
  ])('allows in %s: %s', async (filePath, code) => {
    expect(await ruleIds(filePath, code)).toEqual([])
  })
})
