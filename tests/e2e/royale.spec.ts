import { test, expect } from '@playwright/test';
test('two separate guests complete a duel and restore the result', async ({ browser, baseURL }) => {
  test.setTimeout(240000);
  const pages = await Promise.all(
    [0, 1].map(() => browser.newPage({ baseURL, viewport: { width: 810, height: 530 } })),
  );
  const errors: string[] = [];
  const nonce = Date.now().toString(36);
  for (const [i, page] of pages.entries()) {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.error(msg.text());
    });
    await page.goto('/royale.html');
    await page.locator('#guest').waitFor({ timeout: 70000 });
    await page.locator('#guest').click();
    await page.locator('#name').fill('Guest' + i + nonce);
    if (!i) {
      await page.selectOption('#coat', 'sage');
      await page.click('#portrait');
      await expect(page.locator('#portrait')).toHaveText('Full view');
      for (const key of ['face', 'hair', 'cut', 'tone', 'build']) await page.selectOption('#' + key, { index: 2 });
      await page.click('#portrait');
      await page.click('#practice');
      await expect(page.locator('#clock')).toContainText('Cover', { timeout: 30000 });
      await expect(page.locator('#objective')).toContainText('10s');
      await expect(page.locator('#metres')).toContainText('m to guest');
      await expect(page.locator('#tag')).toBeHidden();
      await page.click('#leave');
      await page.click('#again');
    }
    await page.click('#queue');
    if (!i) await expect(page.locator('#queue')).toHaveText('Cancel search', { timeout: 30000 });
  }
  const [a, b] = pages;
  await expect(a.locator('#lesson')).toBeHidden();
  await expect(a.locator('#tag')).toBeVisible({ timeout: 30000 });
  for (const page of pages) await expect(page.locator('#clock')).toContainText('Cover', { timeout: 30000 });
  // Spawn points face one another. Approach and repeatedly try a close-range tag.
  await a.bringToFront();
  await expect(a.locator('#clock')).toBeVisible();
  await a.keyboard.down('w');
  const timer = setInterval(() => void a.keyboard.press('f').catch(() => {}), 180);
  try {
    await expect(a.locator('#result')).toHaveText('Victory', { timeout: 30000 });
  } finally {
    clearInterval(timer);
    await a.keyboard.up('w');
  }
  await expect(b.locator('#result')).toHaveText('Defeat');
  await expect(a.locator('#reason')).toContainText('Result saved');
  await a.reload();
  await expect(a.locator('#stats')).toContainText('1 WINS', { timeout: 45000 });
  await expect(a.locator('#coat')).toHaveValue('sage');
  for (const key of ['face', 'hair', 'cut', 'tone', 'build']) {
    await expect(a.locator('#' + key)).toHaveJSProperty('selectedIndex', 2);
  }
  expect(errors).toEqual([]);
  await Promise.all(pages.map((p) => p.close()));
});
