import { test, expect } from '@playwright/test';
import { cleanupSessions, createSession, readTerminalBuffer, uniqueName } from '../helpers.js';

let session;

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
  session = await createSession(request, uniqueName('e2e-sess'));
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

async function openSession(page) {
  await page.goto(`/session/${session.id}`);
  await expect.poll(() => readTerminalBuffer(page), { timeout: 10000 })
    .toMatch(/[$#>]/); // shell prompt rendered
}

test('CAP-SESSION-MGMT: typing reaches the real PTY and echoes back', async ({ page }) => {
  await openSession(page);
  await page.locator('#terminal-container').click();
  await page.keyboard.type('echo hello-e2e\n');
  await expect.poll(() => readTerminalBuffer(page), { timeout: 10000 })
    .toContain('hello-e2e');
});

test('RESPONSIVE-LAYOUT: split drag keeps the divider clamped to 15–85%', async ({ page }) => {
  await openSession(page);
  const box = await page.locator('#resizer').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 4000, box.y + box.height / 2, { steps: 5 }); // far past the left edge
  await page.mouse.up();
  const pct = await page.evaluate(() =>
    parseFloat(getComputedStyle(document.querySelector('.session-layout')).getPropertyValue('--terminal-split')));
  expect(pct).toBeGreaterThanOrEqual(15);
  expect(pct).toBeLessThanOrEqual(85);
});

test('INV-WS-RECONNECT-POLICY: dropped socket reconnects to connected', async ({ page }) => {
  await openSession(page);
  await page.evaluate(() => window.__ws.close());
  await expect(page.getByText('reconnecting', { exact: false })).toBeVisible({ timeout: 3000 });
  await expect(page.locator('#status-bar .dot-connected')).toBeVisible({ timeout: 10000 });
});

test('REQ-DISPLACED-RECLAIM: second client displaces the first, message-only', async ({ page, browser }) => {
  await openSession(page);
  const other = await browser.newPage();
  await other.goto(`/session/${session.id}`);
  await expect(page.locator('#status-bar', { hasText: 'opened in another tab' })).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#status-reconnect-btn')).toHaveCount(0); // displaced: no reconnect affordance
  await other.close();
});

test('EVT-WS-CLOSED: server-side kill raises the Session-ended layer', async ({ page, request }) => {
  await openSession(page);
  await request.delete(`/api/sessions/${session.id}`);
  await expect(page.locator('#session-ended')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('#session-ended')).toContainText('Session ended');
});

test('CAP-NOTES: type, Send makes the tab read-only and pastes into the terminal', async ({ page }) => {
  await openSession(page);
  await page.locator('.cm-content').click();
  await page.keyboard.type('echo note-e2e');
  await page.click('#etn-send');
  await expect(page.locator('.editor-tab.readonly')).toHaveCount(1);
  await expect.poll(() => readTerminalBuffer(page), { timeout: 10000 })
    .toContain('echo note-e2e');
});

test('OUT-NOTES-EXPORT: Export downloads notes-{sessionName}-{yyyymmdd-HHmm}.md', async ({ page }) => {
  await openSession(page);
  await page.locator('.cm-content').click();
  await page.keyboard.type('export me');
  await page.click('#etn-send');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('#etn-export'),
  ]);
  expect(download.suggestedFilename()).toMatch(
    new RegExp(`^notes-${session.name}-\\d{8}-\\d{4}\\.md$`));
});

test('CAP-PRESET-MGMT: popup lists recents and inserts at cursor', async ({ page, request }) => {
  await request.put('/api/presets', {
    data: { presets: [{ id: 'e2e-ins', title: 'Insert Me', content: 'echo preset-insert' }], recentlyUsed: ['e2e-ins'] },
  });
  await openSession(page);
  await page.locator('.cm-content').click();
  await page.click('#etn-preset');
  await page.locator('#preset-popup-items > div', { hasText: 'Insert Me' }).first().click();
  await expect(page.locator('.cm-content')).toContainText('echo preset-insert', { timeout: 5000 });
});

test('unknown message type on the WS is ignored, connection survives (REQ-EVT)', async ({ page }) => {
  await openSession(page);
  await page.evaluate(() => window.__ws.send(JSON.stringify({ type: 'bogus-frame-e2e' })));
  await page.locator('#terminal-container').click();
  await page.keyboard.type('echo still-alive\n');
  await expect.poll(() => readTerminalBuffer(page), { timeout: 10000 })
    .toContain('still-alive');
});
