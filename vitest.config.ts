import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom', // parseTtml needs DOMParser
    include: ['tests/**/*.test.ts'],
  },
});
