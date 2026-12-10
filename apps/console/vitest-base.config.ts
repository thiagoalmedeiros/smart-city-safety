import { defineConfig } from 'vitest/config';

// Extra settings for `ng test` (Angular's Vitest runner): coverage thresholds.
export default defineConfig({
  test: {
    coverage: {
      thresholds: { lines: 95, functions: 95, branches: 90, statements: 95 },
    },
  },
});
