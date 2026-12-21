import { defineConfig } from '@playwright/test';

// The battery deletes every session and replaces the preset store on the
// server it hits, so it never defaults to one (Quality REQ-E2E). Run it with
// `make test-e2e` (a throwaway container), or set E2E_BASE_URL to a server
// started for the battery alone.
const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) {
  throw new Error(
    'E2E_BASE_URL is not set. Run `make test-e2e`, which starts a throwaway ' +
    'container, or point E2E_BASE_URL at a server whose data may be destroyed ' +
    '(never the demo).',
  );
}

export default defineConfig({
  testDir: './e2e',
  timeout: 30000,
  retries: 0,
  workers: 1,
  use: {
    baseURL,
    headless: true,
  },
  projects: [
    {
      name: 'desktop',
      testMatch: /desktop\/.*\.spec\.js/,
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile',
      testMatch: /mobile\/.*\.spec\.js/,
      use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
    },
  ],
});
