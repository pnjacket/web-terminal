import { test, expect } from '@playwright/test';
import { cleanupSessions, createSession, readTerminalBuffer, uniqueName } from '../helpers.js';

let session;

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
  session = await createSession(request, uniqueName('e2e-sren'));
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

async function openSession(page) {
  await page.goto(`/session/${session.id}`);
  await expect.poll(() => readTerminalBuffer(page), { timeout: 10000 })
    .toMatch(/[$#>]/); // shell prompt rendered
  await expect(page).toHaveTitle(session.name);
}

const bar = (page) => page.locator('#status-bar');
const pencil = (page) => bar(page).getByRole('button', { name: 'Rename session' });
const field = (page) => bar(page).locator('.rename-input');

async function listedName(request) {
  const sessions = await (await request.get('/api/sessions')).json();
  return sessions.find((s) => s.id === session.id)?.name;
}

test('CONTROL-RENAME session page: Enter saves, the title and bar update, focus returns to the pencil', async ({ page, request }) => {
  const next = uniqueName('e2e-sren-new');
  await openSession(page);
  await pencil(page).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue(session.name);
  await field(page).fill(next);
  await field(page).press('Enter');
  await expect(bar(page).locator('.rename-name')).toHaveText(next);
  await expect(page).toHaveTitle(next);
  await expect(pencil(page)).toBeFocused();
  expect(await listedName(request)).toBe(next);
});

test('CONTROL-RENAME session page: the bar grows to a second line while editing and the terminal re-fits', async ({ page }) => {
  await openSession(page);
  const rows = () => page.evaluate(() => window.__xterm.rows);
  const barHeight = async () => (await bar(page).boundingBox()).height;
  const idleHeight = await barHeight();
  const idleRows = await rows();
  await pencil(page).click();
  await expect.poll(barHeight).toBeGreaterThan(idleHeight + 10);
  await expect.poll(rows).toBeLessThan(idleRows);
  // The field spans the bar's second line.
  const barBox = await bar(page).boundingBox();
  const fieldBox = await field(page).boundingBox();
  expect(fieldBox.width).toBeGreaterThan(barBox.width * 0.9);
  await field(page).fill('');
  await field(page).press('Enter');
  await expect(bar(page).locator('.rename-error')).toHaveText('Name is required');
  await field(page).press('Escape');
  await expect.poll(barHeight).toBe(idleHeight);
  await expect.poll(rows).toBe(idleRows);
});

test('EVT-WS-RENAMED: a rename elsewhere retitles the open page without a reload', async ({ page, request }) => {
  const next = uniqueName('e2e-sren-pushed');
  await openSession(page);
  await request.patch(`/api/sessions/${session.id}`, { data: { name: next } });
  // Well inside the 5 s status refresh: the pushed frame did it.
  await expect(page).toHaveTitle(next, { timeout: 2000 });
  await expect(bar(page).locator('.rename-name')).toHaveText(next);
});

test('EVT-WS-RENAMED: an open field keeps its typed text; Escape restores the latest name', async ({ page, request }) => {
  const next = uniqueName('e2e-sren-pushed');
  await openSession(page);
  await pencil(page).click();
  await field(page).fill('half-typed');
  await request.patch(`/api/sessions/${session.id}`, { data: { name: next } });
  await expect(page).toHaveTitle(next, { timeout: 2000 });
  await expect(field(page)).toHaveValue('half-typed');
  await expect(field(page)).toBeFocused();
  await field(page).press('Escape');
  await expect(bar(page).locator('.rename-name')).toHaveText(next);
});

test('SCREEN-SESSION name source: a rename while detached shows after re-attach', async ({ page, request }) => {
  const next = uniqueName('e2e-sren-detached');
  await openSession(page);
  await page.route('**/api/sessions', (route) => route.abort()); // hold the status refresh
  await page.evaluate(() => window.__ws.close());
  await expect(bar(page)).toContainText('reconnecting', { timeout: 3000 });
  await request.patch(`/api/sessions/${session.id}`, { data: { name: next } });
  await page.unroute('**/api/sessions');
  await expect(bar(page).locator('.dot-connected')).toBeVisible({ timeout: 10000 });
  await expect(page).toHaveTitle(next, { timeout: 3000 });
});

test('CONTROL-RENAME session page: the pencil works while displaced', async ({ page, browser, request }) => {
  const next = uniqueName('e2e-sren-displaced');
  await openSession(page);
  const other = await browser.newPage();
  await other.goto(`/session/${session.id}`);
  await expect(bar(page)).toContainText('opened in another tab', { timeout: 10000 });
  await pencil(page).click();
  await field(page).fill(next);
  await field(page).press('Enter');
  await expect(page).toHaveTitle(next);
  expect(await listedName(request)).toBe(next);
  // The attached tab hears about it through its socket.
  await expect(other).toHaveTitle(next, { timeout: 2000 });
  await other.close();
});

test('CONTROL-RENAME session page: a 404 enters the session-ended state and stops reconnecting', async ({ page }) => {
  await openSession(page);
  await page.route(`**/api/sessions/${session.id}`, (route) => {
    if (route.request().method() === 'PATCH') {
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"session not found"}' });
    }
    return route.continue();
  });
  const sockets = [];
  page.on('websocket', (ws) => sockets.push(ws));
  await pencil(page).click();
  await field(page).fill(uniqueName('e2e-gone'));
  await field(page).press('Enter');
  await expect(page.locator('#session-ended')).toBeVisible();
  await expect(bar(page).locator('.rename-error')).toHaveText('Session no longer exists');
  await page.waitForTimeout(2500); // longer than the first reconnect backoff
  expect(sockets.length).toBe(0);
});

test('OUT-NOTES-EXPORT: an export after a rename uses the new name', async ({ page, request }) => {
  const next = uniqueName('e2e-sren-export');
  await openSession(page);
  await request.patch(`/api/sessions/${session.id}`, { data: { name: next } });
  await expect(page).toHaveTitle(next, { timeout: 2000 });
  const download = page.waitForEvent('download');
  await page.click('#etn-export');
  expect((await download).suggestedFilename()).toContain(`notes-${next}-`);
});

test('Kill from the status bar still ends the session', async ({ page, request }) => {
  await openSession(page);
  await bar(page).getByRole('button', { name: 'Kill' }).click();
  await expect.poll(() => listedName(request)).toBeUndefined();
});
