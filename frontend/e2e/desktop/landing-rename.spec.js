import { test, expect } from '@playwright/test';
import { cleanupSessions, createSession, uniqueName } from '../helpers.js';

test.beforeEach(async ({ request }) => {
  await cleanupSessions(request);
});
test.afterEach(async ({ request }) => {
  await cleanupSessions(request);
});

function row(page, id) {
  return page.locator(`#sessions-tbody tr[data-session-id="${id}"]`);
}

async function listedName(request, id) {
  const sessions = await (await request.get('/api/sessions')).json();
  return sessions.find((s) => s.id === id)?.name;
}

test('CONTROL-RENAME landing: Enter saves, the row shows the new name, focus returns to the pencil', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  const next = uniqueName('e2e-renamed');
  await page.goto('/');
  const r = row(page, s.id);
  const pencil = r.getByRole('button', { name: 'Rename session' });
  await pencil.click();
  const field = r.locator('.rename-input');
  await expect(field).toBeFocused();
  await expect(field).toHaveValue(s.name);
  await expect(pencil).toBeHidden();
  await field.fill(next);
  await field.press('Enter');
  await expect(r.locator('.rename-name')).toHaveText(next);
  await expect(field).toBeHidden();
  await expect(pencil).toBeFocused();
  expect(await listedName(request, s.id)).toBe(next);
});

test('CONTROL-RENAME landing: keyboard opens the field from the pencil (A11Y-RENAME)', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  await page.goto('/');
  const r = row(page, s.id);
  await r.getByRole('button', { name: 'Rename session' }).focus();
  await page.keyboard.press('Enter');
  await expect(r.locator('.rename-input')).toBeFocused();
});

test('CONTROL-RENAME landing: Escape cancels without a request', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  await page.goto('/');
  const r = row(page, s.id);
  let patches = 0;
  page.on('request', (req) => { if (req.method() === 'PATCH') patches++; });
  await r.getByRole('button', { name: 'Rename session' }).click();
  await r.locator('.rename-input').fill('discarded');
  await r.locator('.rename-input').press('Escape');
  await expect(r.locator('.rename-name')).toHaveText(s.name);
  await expect(r.getByRole('button', { name: 'Rename session' })).toBeFocused();
  expect(patches).toBe(0);
  expect(await listedName(request, s.id)).toBe(s.name);
});

test('CONTROL-RENAME landing: losing focus saves', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  const next = uniqueName('e2e-blur');
  await page.goto('/');
  const r = row(page, s.id);
  await r.getByRole('button', { name: 'Rename session' }).click();
  await r.locator('.rename-input').fill(next);
  await page.click('.header-title');
  await expect(r.locator('.rename-name')).toHaveText(next);
  expect(await listedName(request, s.id)).toBe(next);
});

test('CONTROL-RENAME landing: a duplicate name shows "Name already in use" and keeps the field', async ({ page, request }) => {
  const a = await createSession(request, uniqueName('e2e-a'));
  const b = await createSession(request, uniqueName('e2e-b'));
  await page.goto('/');
  const r = row(page, a.id);
  await r.getByRole('button', { name: 'Rename session' }).click();
  const field = r.locator('.rename-input');
  await field.fill(b.name);
  await field.press('Enter');
  const error = r.locator('.rename-error');
  await expect(error).toHaveText('Name already in use');
  await expect(field).toBeVisible();
  await expect(field).toHaveValue(b.name);
  await expect(field).toHaveAttribute('aria-describedby', await error.getAttribute('id'));
  expect(await listedName(request, a.id)).toBe(a.name);
});

test('CONTROL-RENAME landing: an empty name shows "Name is required" without a request', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  await page.goto('/');
  const r = row(page, s.id);
  let patches = 0;
  page.on('request', (req) => { if (req.method() === 'PATCH') patches++; });
  await r.getByRole('button', { name: 'Rename session' }).click();
  await r.locator('.rename-input').fill('   ');
  await r.locator('.rename-input').press('Enter');
  await expect(r.locator('.rename-error')).toHaveText('Name is required');
  await expect(r.locator('.rename-input')).toBeFocused();
  expect(patches).toBe(0);
});

test('SCREEN-LANDING refresh: an open edit keeps its typed text while other rows update', async ({ page, request }) => {
  const a = await createSession(request, uniqueName('e2e-a'));
  const b = await createSession(request, uniqueName('e2e-b'));
  const bNext = uniqueName('e2e-b-elsewhere');
  await page.goto('/');
  const ra = row(page, a.id);
  await ra.getByRole('button', { name: 'Rename session' }).click();
  const field = ra.locator('.rename-input');
  await field.fill('half-typed');
  await request.patch(`/api/sessions/${b.id}`, { data: { name: bNext } });
  await expect(row(page, b.id).locator('.rename-name')).toHaveText(bNext, { timeout: 7000 });
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('half-typed');
});

test('SCREEN-LANDING refresh: a vanished session\'s row goes even while editing', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  await page.goto('/');
  const r = row(page, s.id);
  await r.getByRole('button', { name: 'Rename session' }).click();
  await r.locator('.rename-input').fill('half-typed');
  await request.delete(`/api/sessions/${s.id}`);
  await expect(r).toHaveCount(0, { timeout: 7000 });
});

test('CONTROL-RENAME landing: a 404 shows "Session no longer exists"', async ({ page, request }) => {
  const s = await createSession(request, uniqueName('e2e-ren'));
  await page.goto('/');
  // Hold the list refresh so the row stays while the rename meets the 404.
  await page.route('**/api/sessions', (route) => route.abort());
  const r = row(page, s.id);
  await r.getByRole('button', { name: 'Rename session' }).click();
  await request.delete(`/api/sessions/${s.id}`);
  await r.locator('.rename-input').fill(uniqueName('e2e-gone'));
  await r.locator('.rename-input').press('Enter');
  await expect(r.locator('.rename-error')).toHaveText('Session no longer exists');
});
