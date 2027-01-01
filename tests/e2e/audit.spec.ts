import { expect, test } from '@playwright/test';

test('no overflow on mobile, works offline, no external requests', async ({ page, context }) => {
  const external: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) external.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(page.getByText('أضيفت بيانات تجريبية.')).toBeVisible();
  for (const path of [
    '/',
    '/transactions',
    '/upcoming',
    '/recurring',
    '/debts',
    '/accounts',
    '/categories',
    '/settings',
  ]) {
    await page.goto(path);
    await expect(page.getByText('جارٍ التحميل…')).toHaveCount(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      path,
    ).toBeLessThanOrEqual(375);
    if (path === '/') {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: '/tmp/dash.png', fullPage: true });
    }
    if (path === '/transactions') await page.screenshot({ path: '/tmp/tx.png' });
  }
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.goto('/accounts');
  await expect(page.getByText('حساب (تجريبي)')).toBeVisible();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
