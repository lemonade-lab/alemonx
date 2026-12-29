import { defineConfig } from 'vitest/config'
export default defineConfig({
  cacheDir: process.env.ALEMONX_TEST_CACHE,
  test: { include: ['tests/**/*.test.ts'], environment: 'node' }
})
