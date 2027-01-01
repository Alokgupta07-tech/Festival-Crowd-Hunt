import { test, expect } from '@playwright/test';
test('start, move, pause, switch difficulty and play again', async ({ page }) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('/lantern.html');
  await expect(page.locator('#start')).toBeEnabled({ timeout: 60000 });
  await page.click('#how');
  await page.click('#go');
  await page.click('#start');
  await expect(page.locator('#clock')).toBeVisible();
  await page.keyboard.down('w');
  try {
    await expect(page.locator('#marker span')).not.toHaveText('7 m', { timeout: 20000 });
  } finally {
    await page.keyboard.up('w');
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('#heading')).toHaveText('Paused', { timeout: 12000 });
  const time = await page.locator('#clock').innerText();
  await page.waitForTimeout(1300);
  expect(await page.locator('#clock').innerText()).toBe(time);
  await page.click('#quit');
  await page.click('#expert');
  await page.click('#start');
  await expect(page.locator('#clock')).toHaveText(/01:[12]\d/);
  await page.click('#pause');
  await page.click('#go');
  await expect(page.locator('#panel')).not.toBeVisible();
  expect(errors).toEqual([]);
});
