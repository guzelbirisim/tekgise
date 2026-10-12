import { defineConfig } from 'vitest/config'

// The tests cover core/ (ingest, merge, search); they do not need Nuxt.
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], environment: 'node', testTimeout: 20000 },
})
