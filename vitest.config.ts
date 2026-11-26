import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Die Erkennungs-Tests rechnen viel; auf langsamen CI-Rechnern großzügig sein.
    testTimeout: 120000,
    teardownTimeout: 60000,
  },
});
