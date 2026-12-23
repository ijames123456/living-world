import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

// Layer rules: docs/architecture/ARCHITECTURE.md section 2 (D-013).
// They match relative imports, so do not add path aliases without updating them.

/** Matches a relative import that reaches into one of the given layers. */
const layer = (names) => `^(\\.\\./)+(${names})(/|$)`

/** Matches anything in simulation except simulation/selectors. */
const simulationInternals = '^(\\.\\./)+simulation(/(?!selectors(/|$))|$)'

/** Matches anything in app except app/store. */
const appInternals = '^(\\.\\./)+app(/(?!store(/|$))|$)'

const restrictImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
})

const noUiFrameworks = {
  regex: '^(react|react-dom|phaser)(/|$)',
  message: 'This layer must not depend on React or Phaser.',
}

const readOnlySimulation = {
  regex: simulationInternals,
  allowTypeImports: true,
  message: 'Import only types or simulation/selectors. Never call simulation mutators.',
}

/** Keeps shared and simulation pure and deterministic (D-015). */
const pureCode = {
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: 'Use the seeded PRNG in shared/rng.' },
  ],
  'no-restricted-globals': [
    'error',
    'window',
    'document',
    'setTimeout',
    'setInterval',
    'requestAnimationFrame',
    'performance',
    'Date',
  ],
}

/** Remembered tiles have cached counts, so writes go through `writeTile` (D-076). */
const rememberedTiles = ':matches([object.name="memory"], [object.property.name="memory"])[property.name="tiles"]'
const tileWrite = 'Write remembered tiles with writeTile (simulation/memory/tileStats).'

export default defineConfig(
  globalIgnores(['dist', 'coverage', '.claude']),
  tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: `AssignmentExpression > MemberExpression.left > ${rememberedTiles}.object`, message: tileWrite },
        {
          selector: `CallExpression > MemberExpression.callee[property.name=/^(fill|splice|push|copyWithin)$/] > ${rememberedTiles}.object`,
          message: tileWrite,
        },
      ],
    },
  },
  {
    // AGENTS.md: function body max 40 lines, blank lines and comments included.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'max-lines-per-function': ['error', { max: 40, skipBlankLines: false, skipComments: false }],
    },
  },
  {
    // AGENTS.md: a file under src/ is at most 400 lines, blank lines and comments included.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: false, skipComments: false }],
    },
  },
  {
    files: ['src/shared/**/*.{ts,tsx}'],
    rules: {
      ...pureCode,
      ...restrictImports(noUiFrameworks, {
        regex: layer('app|ui|rendering|simulation'),
        message: 'shared must not import other project layers.',
      }),
    },
  },
  {
    files: ['src/simulation/**/*.{ts,tsx}'],
    rules: {
      ...pureCode,
      ...restrictImports(noUiFrameworks, {
        regex: layer('app|ui|rendering'),
        message: 'simulation may import only shared.',
      }),
    },
  },
  {
    files: ['src/rendering/**/*.{ts,tsx}'],
    rules: restrictImports(readOnlySimulation, {
      regex: `^(react|react-dom)(/|$)|${layer('app|ui')}`,
      message: 'rendering may import only shared and read-only simulation.',
    }),
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: restrictImports(readOnlySimulation, {
      regex: `^phaser(/|$)|${layer('rendering')}|${appInternals}`,
      message: 'ui may import only shared, read-only simulation and app/store.',
    }),
  },
)
