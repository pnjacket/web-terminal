// JOURNEY-RENAME, shared by the desktop and phone projects: list → rename
// from a row → connect → the tab title shows the new name → rename again from
// the status bar → back to the list, which shows the latest name. With the
// session open in another tab, a rename from the list retitles that tab
// without a reload; a duplicate or empty name shows its error and the edit
// stays open; Escape cancels.
//
// Each step saves a screenshot into the test's output folder (test-results/,
// not committed) so a run doubles as the flow's screenshot proof.

import { expect } from '@playwright/test';
import { createSession, readTerminalBuffer, uniqueName } from './helpers.js';

export async function runRenameJourney({ page, request }, testInfo, { touch = false } = {}) {
  let step = 0;
  const shot = async (p, caption) => {
    step += 1;
    const file = `${String(step).padStart(2, '0')}-${caption}.png`;
    await p.screenshot({ path: testInfo.outputPath(file) });
  };
  const activate = (locator) => (touch ? locator.tap() : locator.click());

  const first = uniqueName('journey');
  const renamed = uniqueName('journey-renamed');
  const renamedAgain = uniqueName('journey-again');
  const pushed = uniqueName('journey-pushed');
  const s = await createSession(request, first);
  const other = await createSession(request, uniqueName('journey-other'));

  // 1. The list, then rename the session from its row.
  await page.goto('/');
  const row = page.locator(`#sessions-tbody tr[data-session-id="${s.id}"]`);
  const rowPencil = row.getByRole('button', { name: 'Rename session' });
  const rowField = row.locator('.rename-input');
  await expect(row.locator('.rename-name')).toHaveText(first);
  await shot(page, 'list-before-rename');

  await activate(rowPencil);
  await expect(rowField).toBeFocused();
  await shot(page, 'row-field-open');

  // A duplicate name shows its error; the edit stays open.
  await rowField.fill(other.name);
  await rowField.press('Enter');
  await expect(row.locator('.rename-error')).toHaveText('Name already in use');
  await expect(rowField).toBeVisible();
  await shot(page, 'row-duplicate-error');

  // An empty name shows its error; the edit stays open.
  await rowField.fill('');
  await rowField.press('Enter');
  await expect(row.locator('.rename-error')).toHaveText('Name is required');
  await expect(rowField).toBeVisible();

  // Escape cancels.
  await rowField.press('Escape');
  await expect(row.locator('.rename-name')).toHaveText(first);

  await activate(rowPencil);
  await rowField.fill(renamed);
  await rowField.press('Enter');
  await expect(row.locator('.rename-name')).toHaveText(renamed);
  await shot(page, 'row-renamed');

  // 2. Connect: the new tab's title is the new name.
  const [tab] = await Promise.all([
    page.context().waitForEvent('page'),
    activate(row.locator('.btn-connect')),
  ]);
  await tab.waitForLoadState();
  await expect.poll(() => readTerminalBuffer(tab), { timeout: 15000 }).toMatch(/[$#>]/);
  await expect(tab).toHaveTitle(renamed);
  await shot(tab, 'session-title-shows-new-name');

  // 3. Rename again from the status bar.
  const bar = tab.locator('#status-bar');
  const barField = bar.locator('.rename-input');
  await activate(bar.getByRole('button', { name: 'Rename session' }));
  await expect(barField).toBeFocused();
  await barField.fill(renamedAgain);
  await shot(tab, 'status-bar-field-open');
  if (touch) {
    // Tapping away saves.
    await tab.locator('#editor-area').tap();
  } else {
    await barField.press('Enter');
  }
  await expect(tab).toHaveTitle(renamedAgain);
  await expect(bar.locator('.rename-name')).toHaveText(renamedAgain);
  await shot(tab, 'status-bar-renamed');

  // 4. Back to the list: it shows the latest name (by its next refresh).
  await page.bringToFront();
  await expect(row.locator('.rename-name')).toHaveText(renamedAgain, { timeout: 7000 });
  await shot(page, 'list-shows-latest-name');

  // 5. A rename from the list retitles the open tab without a reload.
  await activate(rowPencil);
  await rowField.fill(pushed);
  await rowField.press('Enter');
  await expect(row.locator('.rename-name')).toHaveText(pushed);
  await expect(tab).toHaveTitle(pushed, { timeout: 2000 });
  await expect(tab.locator('#status-bar .rename-name')).toHaveText(pushed);
  await tab.bringToFront();
  await shot(tab, 'open-tab-retitled-live');

  await tab.close();
}
