import { defineConfig } from 'vitest/config';

/** Runs against a local Supabase stack (npm run db:start). It creates and deletes accounts there, never on a hosted project. */
export default defineConfig({
  resolve: { alias: { '@': new URL('./src', import.meta.url).pathname } },
  // One file at a time: they share one database, and one of them removes every other admin.
  test: { environment: 'node', fileParallelism: false, include: ['tests/cloud/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 60_000 },
});
