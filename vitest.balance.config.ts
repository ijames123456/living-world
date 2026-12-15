import { defineConfig } from 'vitest/config'

// Slow balance runs (`npm run balance`). Kept out of `npm test`, see tests/balance.
export default defineConfig({
  test: {
    include: ['tests/balance/**/*.balance.ts'],
  },
})
