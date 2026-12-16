import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { worldLogPlugin } from './tools/worldLogPlugin.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), worldLogPlugin()],
  build: {
    rolldownOptions: {
      // Phaser changes rarely, so the browser can cache it apart from the app code.
      output: {
        codeSplitting: { groups: [{ name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ }] },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
  },
})
