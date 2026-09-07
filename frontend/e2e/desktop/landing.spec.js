import { test, expect } from '@playwright/test';
import { cleanupSessions, createSession, uniqueName } from '../helpers.js';

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

test('SCREEN-LANDING: empty state on a fresh server', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#empty-state')).toBeVisible();
  expect(await page.locator('#sessions-tbody tr').count()).toBe(0);
});

test('new-session modal: opens with focus in the input', async ({ page }) => {
  await page.goto('/');
  await page.click('#new-session-btn');
  await expect(page.locator('#modal')).toBeVisible();
  const active = await page.evaluate(() => document.activeElement.id);
  expect(active).toBe('modal-input');
});

test('new-session modal: empty name shows the required error', async ({ page }) => {
  await page.goto('/');
  await page.click('#new-session-btn');
  await page.click('#modal-create');
  await expect(page.locator('#modal-error')).toHaveText(/required/i);
  await expect(page.locator('#modal')).toBeVisible();
});

test('new-session modal: whitespace-only name rejected like empty', async ({ page }) => {
  await page.goto('/');
  await page.click('#new-session-btn');
  await page.fill('#modal-input', '   ');
  await page.click('#modal-create');
  // client trims -> required error; even submitted, the 400 path shows failure.
  await expect(page.locator('#modal-error')).toHaveText(/required|Failed/i);
});

test('new-session modal: create adds a row and closes', async ({ page }) => {
  await page.goto('/');
  const name = uniqueName('e2e-land');
  await page.click('#new-session-btn');
  await page.fill('#modal-input', name);
  await page.click('#modal-create');
  await expect(page.locator('#sessions-tbody')).toContainText(name);
  await expect(page.locator('#modal')).toBeHidden();
});

test('REQ-MODAL-CONTRACT: keyboard focus stays trapped in the modal', async ({ page }) => {
  await page.goto('/');
  await page.click('#new-session-btn');
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() =>
      document.getElementById('modal').contains(document.activeElement));
    expect(inside).toBe(true);
  }
});

test('REQ-MODAL-CONTRACT: Esc closes the modal and restores focus', async ({ page }) => {
  await page.goto('/');
  await page.click('#new-session-btn');
  await page.keyboard.press('Escape');
  await expect(page.locator('#modal')).toBeHidden();
  const active = await page.evaluate(() => document.activeElement.id);
  expect(active).toBe('new-session-btn');
});

test('STATE-LANDING: fetch failure shows a recoverable error with working Retry', async ({ page }) => {
  await page.route('**/api/sessions', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#load-error')).toBeVisible();
  await page.unroute('**/api/sessions');
  await page.reload();
  await expect(page.locator('#load-error')).toBeHidden();

  await page.goto('/');
  await expect(page.locator('#load-error')).toBeHidden();
  await page.route('**/api/sessions', (route) => route.abort());
  await page.waitForTimeout(5100); // auto-refresh tick surfaces the failure
  await expect(page.locator('#load-error')).toBeVisible();
  await page.unroute('**/api/sessions');
  await page.click('#load-error-retry');
  await expect(page.locator('#load-error')).toBeHidden();
});

test('kill removes the session row', async ({ page, request }) => {
  const session = await createSession(request, uniqueName('e2e-kill'));
  await page.goto('/');
  await expect(page.locator('#sessions-tbody')).toContainText(session.name);
  const row = page.locator('#sessions-tbody tr', { hasText: session.name });
  await row.locator('.btn-kill').click();
  await expect(page.locator('#sessions-tbody')).not.toContainText(session.name, { timeout: 6000 });
});

test('landing Presets button opens the editor modal with the store', async ({ page, request }) => {
  await request.put('/api/presets', {
    data: { presets: [{ id: 'e2e-p1', title: 'E2E Preset One', content: 'echo one' }], recentlyUsed: [] },
  });
  await page.goto('/');
  await page.click('#presets-btn');
  await expect(page.locator('.preset-overlay')).toBeVisible();
  await expect(page.locator('.preset-overlay')).toContainText('E2E Preset One');
});
