import { test, expect } from '@playwright/test';
import { cleanupSessions, readTerminalBuffer, uniqueName } from '../helpers.js';

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

// JOURNEY-MOBILE-ATTACH: phone viewport -> list -> create -> connect -> observe -> minimal input.
test('mobile journey: create, connect, observe output, send minimal input', async ({ page }) => {
  const name = uniqueName('e2e-mob');

  await page.goto('/');
  await expect(page.locator('#empty-state')).toBeVisible();
  await page.click('#new-session-btn');
  await page.fill('#modal-input', name);
  await page.click('#modal-create');
  await expect(page.locator('#sessions-tbody')).toContainText(name);

  const row = page.locator('#sessions-tbody tr', { hasText: name });
  const [popup] = await Promise.all([
    page.context().waitForEvent('page'),
    row.locator('.btn-connect').click(),
  ]);
  await popup.waitForLoadState();

  await expect
    .poll(() => readTerminalBuffer(popup), { timeout: 15000 })
    .toMatch(/[$#>]/); // output observed

  await popup.locator('#terminal-container').click();
  await popup.keyboard.type('echo mob-ok\n');
  await expect
    .poll(() => readTerminalBuffer(popup), { timeout: 10000 })
    .toContain('mob-ok');

  await popup.close();
});
