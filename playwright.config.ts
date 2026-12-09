import { defineConfig, devices } from '@playwright/test';

// No web server: tests/fixtures.ts answers https://nestpass.ai/partners/ from web/ and aborts every
// other request, so the tests use the production URLs without the network.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
});
