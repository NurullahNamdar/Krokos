import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    // Restaurant rules are evaluated in Europe/Istanbul explicitly; running the
    // suite in a different process TZ proves nothing depends on the host clock.
    env: { TZ: 'America/Los_Angeles' },
  },
});
