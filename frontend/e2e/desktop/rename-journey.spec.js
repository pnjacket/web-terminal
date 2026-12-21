import { test } from '@playwright/test';
import { cleanupSessions } from '../helpers.js';
import { runRenameJourney } from '../rename-journey.js';

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

test('JOURNEY-RENAME: desktop', async ({ page, request }, testInfo) => {
  await runRenameJourney({ page, request }, testInfo);
});
