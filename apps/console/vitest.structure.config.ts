import { defineConfig } from 'vitest/config';

// Structure checks that read the source files from disk (run in plain Node, outside Angular's runner).
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
  },
});
